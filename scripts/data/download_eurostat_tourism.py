#!/usr/bin/env python3
"""Download REAL Eurostat tourism overnight-stay data (tour_occ_nin2m).

Dataset: Nights spent at tourist accommodation establishments by NUTS 2 regions (monthly)
Source: Eurostat Statistics API (JSON-stat 2.0)
Indicator: overnight stays (nights spent) only — NOT arrivals.

This script downloads real data only. Missing values are preserved as null.
No mock/simulated data is generated.
"""

from __future__ import annotations

import csv
import json
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    import requests
except Exception as exc:  # pragma: no cover
    requests = None  # type: ignore
    _REQUESTS_IMPORT_ERROR = exc
else:
    _REQUESTS_IMPORT_ERROR = None

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "data" / "raw" / "eurostat"
PROCESSED_DIR = ROOT / "data" / "processed" / "eurostat"
RAW_FILE = RAW_DIR / "tour_occ_nin2m_2022_2025.json"
PROCESSED_FILE = PROCESSED_DIR / "tourism_nights_monthly.csv"
VALIDATION_FILE = PROCESSED_DIR / "tourism_nights_monthly.validation.json"

DATASET = "tour_occ_nin2m"
BASE_URL = f"https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{DATASET}"
SOURCE = "Eurostat"
UNIT = "NR"  # number
UNIT_LABEL = "Number"

YEARS = [2022, 2023, 2024, 2025]
MONTHS = [f"M{m:02d}" for m in range(1, 13)]
# Romanian NUTS2 regions (Eurostat NUTS 2021 codes present in dataset metadata)
NUTS2_REGIONS = {
    "RO11": "Nord-Vest",
    "RO12": "Centru",
    "RO21": "Nord-Est",
    "RO22": "Sud-Est",
    "RO31": "Sud-Muntenia",
    "RO32": "București-Ilfov",
    "RO41": "Sud-Vest Oltenia",
    "RO42": "Vest",
}
NATIONAL_CODE = "RO"
NATIONAL_NAME = "Romania"

# Fixed filters (as requested)
BASE_PARAMS = {
    "format": "JSON",
    "lang": "EN",
    "freq": "A",  # annual frequency; monthly breakdown is carried by the month dimension
    "c_resid": "TOTAL",
    "nace_r2": "I551-I553",
    "unit": "NR",
}


class DownloadError(RuntimeError):
    pass


def _require_requests() -> None:
    if requests is None:
        raise DownloadError(
            "The 'requests' package is required but not installed. "
            f"Import error: {_REQUESTS_IMPORT_ERROR}. Install with: python3 -m pip install requests"
        )


def _build_params(geos: list[str]) -> list[tuple[str, str]]:
    # Use list of tuples to preserve repeated keys (geo/time/month).
    params: list[tuple[str, str]] = []
    for k, v in BASE_PARAMS.items():
        params.append((k, str(v)))
    for geo in geos:
        params.append(("geo", geo))
    for year in YEARS:
        params.append(("time", str(year)))
    for month in MONTHS:
        params.append(("month", month))
    return params


def fetch_jsonstat(geos: list[str], timeout: int = 60) -> dict[str, Any]:
    _require_requests()
    params = _build_params(geos)
    try:
        resp = requests.get(BASE_URL, params=params, timeout=timeout)
    except requests.exceptions.Timeout as exc:
        raise DownloadError(f"Timeout calling Eurostat API: {exc}") from exc
    except requests.exceptions.RequestException as exc:
        raise DownloadError(f"HTTP/request error calling Eurostat API: {exc}") from exc

    # Eurostat sometimes returns JSON error bodies with non-200 status.
    content_type = resp.headers.get("Content-Type", "")
    body_text = resp.text
    if resp.status_code != 200:
        # Try to surface API error payload
        try:
            payload = resp.json()
        except Exception:
            payload = {"raw": body_text[:1000]}
        raise DownloadError(
            f"Eurostat API error HTTP {resp.status_code} for geos={geos}. Response: {payload}"
        )

    try:
        data = resp.json()
    except ValueError as exc:
        raise DownloadError(
            f"Eurostat response was not valid JSON (Content-Type: {content_type}): {body_text[:500]}"
        ) from exc

    # JSON-stat error shape can include "error"
    if isinstance(data, dict) and data.get("error"):
        raise DownloadError(f"Eurostat API returned error payload: {data.get('error')}")

    # Minimal JSON-stat sanity checks
    for key in ("id", "size", "dimension", "value"):
        if key not in data:
            raise DownloadError(f"Response is not JSON-stat (missing '{key}'). Keys: {list(data.keys())}")
    return data


def _dim_categories(dim: dict[str, Any]) -> list[str]:
    """Return category codes in index order for a JSON-stat dimension."""
    category = dim.get("category", {})
    index = category.get("index", {})
    labels = category.get("label", {})
    if isinstance(index, list):
        # Already ordered list of codes
        return [str(x) for x in index]
    if isinstance(index, dict):
        # Map code -> position
        # Some APIs may include labels without index; handle that too.
        return [code for code, _pos in sorted(index.items(), key=lambda kv: kv[1])]
    if isinstance(labels, dict) and labels:
        # Fallback: label keys (order not guaranteed) — avoid by raising
        # but keep deterministic order.
        return sorted([str(k) for k in labels.keys()])
    raise DownloadError(f"Cannot determine dimension categories: {dim.keys()}")


def parse_jsonstat_nights(data: dict[str, Any], *, geo_level: str) -> list[dict[str, Any]]:
    """Parse JSON-stat observations into flat records.

    Uses JSON-stat dimension ids/sizes/indexes; does not assume ordering.
    Missing values are preserved as None.
    """
    ids = [str(x) for x in data["id"]]
    sizes = [int(x) for x in data["size"]]
    if len(ids) != len(sizes):
        raise DownloadError(f"Invalid JSON-stat: id/size length mismatch ({len(ids)} != {len(sizes)})")

    dimensions = data["dimension"]
    categories: dict[str, list[str]] = {}
    labels: dict[str, dict[str, str]] = {}
    for dim_id in ids:
        if dim_id not in dimensions:
            raise DownloadError(f"JSON-stat dimension '{dim_id}' missing from dimension object")
        dim = dimensions[dim_id]
        categories[dim_id] = _dim_categories(dim)
        cat = dim.get("category", {})
        lab = cat.get("label", {})
        labels[dim_id] = {str(k): str(v) for k, v in lab.items()} if isinstance(lab, dict) else {}
        if len(categories[dim_id]) != sizes[ids.index(dim_id)]:
            # Some dimensions may have sparse categories; trust declared size for indexing but warn via error
            # if index mapping would be unsafe.
            # We'll allow mismatch only when index is dict/list and length matches positions.
            pass

    # Build mapping from linear index -> coordinate tuple following JSON-stat spec:
    # last dimension varies fastest.
    multipliers = [1] * len(sizes)
    for i in range(len(sizes) - 2, -1, -1):
        multipliers[i] = multipliers[i + 1] * sizes[i + 1]
    total = 1
    for s in sizes:
        total *= s

    values = data.get("value")
    # value can be dict (sparse, keys are string/int indexes) or list (dense)
    def get_value_at(linear_index: int) -> Any:
        if isinstance(values, dict):
            # Keys may be strings
            if str(linear_index) in values:
                return values[str(linear_index)]
            if linear_index in values:  # unlikely
                return values[linear_index]
            return None  # missing
        if isinstance(values, list):
            if 0 <= linear_index < len(values):
                return values[linear_index]
            return None
        raise DownloadError(f"Unsupported JSON-stat value type: {type(values)}")

    records: list[dict[str, Any]] = []
    for linear in range(total):
        coords: dict[str, str] = {}
        rem = linear
        for i, dim_id in enumerate(ids):
            pos = rem // multipliers[i]
            rem = rem % multipliers[i]
            cats = categories[dim_id]
            if pos >= len(cats):
                # Should not happen; keep safe
                coords[dim_id] = f"__INDEX_{pos}__"
            else:
                coords[dim_id] = str(cats[pos])

        # Only keep requested dimension combos; but API should already filter.
        geo = coords.get("geo")
        time = coords.get("time")
        month = coords.get("month")
        if not geo or not time or not month:
            continue
        # month is M01..M12, time is year
        try:
            year = int(time)
        except ValueError:
            # skip unexpected
            continue
        if not month.startswith("M") or len(month) != 3:
            continue
        try:
            month_num = int(month[1:])
        except ValueError:
            continue

        raw_val = get_value_at(linear)
        if raw_val is None:
            overnight_stays = None
        else:
            # Eurostat values are numbers; preserve numeric but keep null as null.
            if isinstance(raw_val, (int, float)):
                overnight_stays = raw_val
            elif isinstance(raw_val, str) and raw_val.strip() == "":
                overnight_stays = None
            else:
                # try numeric parse
                try:
                    overnight_stays = float(raw_val)
                    if overnight_stays.is_integer():
                        overnight_stays = int(overnight_stays)
                except Exception as exc:
                    raise DownloadError(f"Non-numeric observation value at index {linear}: {raw_val!r}") from exc

        geo_label = labels.get("geo", {}).get(geo, "")
        records.append(
            {
                "region_code": geo,
                "region_name": geo_label or NUTS2_REGIONS.get(geo) or (NATIONAL_NAME if geo == NATIONAL_CODE else geo),
                "geo_level": geo_level,
                "year": year,
                "month": month,
                "month_num": month_num,
                "overnight_stays": overnight_stays,
                "unit": coords.get("unit", UNIT),
                "source": SOURCE,
                "dataset": DATASET,
                "extraction_date": None,  # filled later
                "c_resid": coords.get("c_resid"),
                "nace_r2": coords.get("nace_r2"),
                "freq": coords.get("freq"),
            }
        )

    return records

def filter_records(records: list[dict[str, Any]], *, allowed_geos: set[str]) -> list[dict[str, Any]]:
    out = []
    for r in records:
        if r["region_code"] not in allowed_geos:
            continue
        if r["year"] not in YEARS:
            continue
        if r["month"] not in MONTHS:
            continue
        # enforce requested filter values if present
        if r.get("c_resid") and r["c_resid"] != "TOTAL":
            continue
        if r.get("nace_r2") and r["nace_r2"] != "I551-I553":
            continue
        if r.get("unit") and r["unit"] != UNIT:
            continue
        if r.get("freq") and r["freq"] != "A":
            continue
        out.append(r)
    return out


def dedupe_records(records: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    seen: dict[tuple[str, int, str], dict[str, Any]] = {}
    duplicates: list[dict[str, Any]] = []
    for r in records:
        key = (r["region_code"], int(r["year"]), r["month"])
        if key in seen:
            duplicates.append({"key": {"region_code": key[0], "year": key[1], "month": key[2]}, "kept": seen[key], "duplicate": r})
            continue
        seen[key] = r
    # stable order
    out = sorted(seen.values(), key=lambda x: (x["region_code"], x["year"], x["month_num"]))
    return out, duplicates


def validate_records(regional: list[dict[str, Any]], national: list[dict[str, Any]]) -> dict[str, Any]:
    issues: list[str] = []
    warnings: list[str] = []

    expected_nuts2 = set(NUTS2_REGIONS.keys())
    expected_keys = {(geo, year, month) for geo in expected_nuts2 for year in YEARS for month in MONTHS}
    actual_keys = {(r["region_code"], int(r["year"]), r["month"]) for r in regional}

    missing_keys = sorted(expected_keys - actual_keys)
    extra_keys = sorted(actual_keys - expected_keys)
    if missing_keys:
        issues.append(f"Missing {len(missing_keys)} expected NUTS2 region/year/month combinations")
    if extra_keys:
        issues.append(f"Found {len(extra_keys)} unexpected NUTS2 region/year/month combinations")

    # coverage checks
    regions_present = sorted({r["region_code"] for r in regional})
    years_present = sorted({int(r["year"]) for r in regional})
    months_present = sorted({r["month"] for r in regional})
    if regions_present != sorted(expected_nuts2):
        issues.append(f"Region coverage mismatch. Present={regions_present}")
    if years_present != YEARS:
        issues.append(f"Year coverage mismatch. Present={years_present}")
    if months_present != MONTHS:
        issues.append(f"Month coverage mismatch. Present={months_present}")

    # missing values
    missing_value_rows = [r for r in regional if r["overnight_stays"] is None]
    if missing_value_rows:
        warnings.append(f"{len(missing_value_rows)} regional observations have missing overnight_stays (kept as null)")

    # national checks
    expected_national_keys = {(NATIONAL_CODE, year, month) for year in YEARS for month in MONTHS}
    actual_national_keys = {(r["region_code"], int(r["year"]), r["month"]) for r in national}
    missing_national = sorted(expected_national_keys - actual_national_keys)
    extra_national = sorted(actual_national_keys - expected_national_keys)
    if missing_national:
        issues.append(f"Missing {len(missing_national)} expected national region/year/month combinations")
    if extra_national:
        issues.append(f"Found {len(extra_national)} unexpected national records")
    missing_national_values = [r for r in national if r["overnight_stays"] is None]
    if missing_national_values:
        warnings.append(f"{len(missing_national_values)} national observations have missing overnight_stays (kept as null)")

    # reconciliation: regional sum vs national (only where both sides non-null)
    reconciliation = []
    nat_by_key = {(int(r["year"]), r["month"]): r["overnight_stays"] for r in national}
    for year in YEARS:
        for month in MONTHS:
            reg_rows = [r for r in regional if int(r["year"]) == year and r["month"] == month]
            reg_vals = [r["overnight_stays"] for r in reg_rows]
            nat_val = nat_by_key.get((year, month))
            reg_missing = any(v is None for v in reg_vals)
            reg_sum = sum(v for v in reg_vals if v is not None) if reg_vals else None
            diff = None
            pct = None
            comparable = (not reg_missing) and (nat_val is not None) and (reg_sum is not None)
            if comparable and nat_val != 0:
                diff = reg_sum - nat_val
                pct = (diff / nat_val) * 100
            reconciliation.append({
                "year": year,
                "month": month,
                "regional_sum": reg_sum,
                "regional_missing_count": sum(1 for v in reg_vals if v is None),
                "national": nat_val,
                "difference_regional_minus_national": diff,
                "difference_pct_of_national": pct,
                "comparable": comparable,
            })
        # annual reconciliation
    annual_reconciliation = []
    for year in YEARS:
        reg_rows = [r for r in regional if int(r["year"]) == year]
        nat_rows = [r for r in national if int(r["year"]) == year]
        reg_missing = any(r["overnight_stays"] is None for r in reg_rows)
        nat_missing = any(r["overnight_stays"] is None for r in nat_rows)
        reg_sum = sum(r["overnight_stays"] for r in reg_rows if r["overnight_stays"] is not None)
        nat_sum = sum(r["overnight_stays"] for r in nat_rows if r["overnight_stays"] is not None)
        comparable = (not reg_missing) and (not nat_missing) and len(reg_rows) == 96 and len(nat_rows) == 12
        diff = (reg_sum - nat_sum) if comparable else None
        pct = ((diff / nat_sum) * 100) if comparable and nat_sum else None
        annual_reconciliation.append({
            "year": year,
            "regional_sum": reg_sum if reg_rows else None,
            "national_sum": nat_sum if nat_rows else None,
            "regional_observations": len(reg_rows),
            "national_observations": len(nat_rows),
            "regional_missing_count": sum(1 for r in reg_rows if r["overnight_stays"] is None),
            "national_missing_count": sum(1 for r in nat_rows if r["overnight_stays"] is None),
            "difference_regional_minus_national": diff,
            "difference_pct_of_national": pct,
            "comparable": comparable,
        })

    # Regional totals by year (reporting)
    regional_totals_by_year = []
    for year in YEARS:
        rows = [r for r in regional if int(r["year"]) == year]
        regional_totals_by_year.append({
            "year": year,
            "overnight_stays_sum": sum(r["overnight_stays"] for r in rows if r["overnight_stays"] is not None),
            "observations": len(rows),
            "missing_observations": sum(1 for r in rows if r["overnight_stays"] is None),
        })
    national_totals_by_year = []
    for year in YEARS:
        rows = [r for r in national if int(r["year"]) == year]
        national_totals_by_year.append({
            "year": year,
            "overnight_stays_sum": sum(r["overnight_stays"] for r in rows if r["overnight_stays"] is not None),
            "observations": len(rows),
            "missing_observations": sum(1 for r in rows if r["overnight_stays"] is None),
        })

    return {
        "ok": len(issues) == 0,
        "issues": issues,
        "warnings": warnings,
        "expected_nuts2_observations": len(expected_keys),
        "actual_nuts2_observations": len(regional),
        "expected_national_observations": len(expected_national_keys),
        "actual_national_observations": len(national),
        "missing_nuts2_keys": missing_keys,
        "missing_national_keys": missing_national,
        "missing_value_rows_count": len(missing_value_rows),
        "missing_value_rows": [
            {"region_code": r["region_code"], "year": r["year"], "month": r["month"]} for r in missing_value_rows
        ],
        "regional_totals_by_year": regional_totals_by_year,
        "national_totals_by_year": national_totals_by_year,
        "annual_reconciliation_regional_vs_national": annual_reconciliation,
        "monthly_reconciliation_regional_vs_national": reconciliation,
    }


def write_raw(payload: dict[str, Any]) -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    RAW_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_processed(records: list[dict[str, Any]]) -> None:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        "region_code", "region_name", "geo_level", "year", "month", "month_num",
        "overnight_stays", "unit", "source", "dataset", "extraction_date",
    ]
    with PROCESSED_FILE.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        for r in records:
            w.writerow({k: r.get(k) for k in fieldnames})


def write_validation(report: dict[str, Any]) -> None:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    VALIDATION_FILE.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main(argv: list[str]) -> int:
    extraction_date = datetime.now(timezone.utc).isoformat()
    geos = list(NUTS2_REGIONS.keys()) + [NATIONAL_CODE]

    print(f"[eurostat] Dataset: {DATASET}")
    print(f"[eurostat] Endpoint: {BASE_URL}")
    print(f"[eurostat] Years: {YEARS}")
    print(f"[eurostat] Months: {MONTHS[0]}..{MONTHS[-1]}")
    print(f"[eurostat] Geos: {geos}")
    print(f"[eurostat] Filters: {BASE_PARAMS}")

    try:
        jsonstat = fetch_jsonstat(geos)
    except Exception as exc:
        print(f"[eurostat] ERROR: {exc}", file=sys.stderr)
        print("[eurostat] No data was fabricated or saved.", file=sys.stderr)
        return 2

    # Parse and split national vs regional
    all_records = parse_jsonstat_nights(jsonstat, geo_level="nuts2")  # temp; corrected below
    # Correct geo_level per record
    for r in all_records:
        r["geo_level"] = "national" if r["region_code"] == NATIONAL_CODE else "nuts2"
        r["extraction_date"] = extraction_date
        # normalize region_name for known codes
        if r["region_code"] in NUTS2_REGIONS:
            r["region_name"] = NUTS2_REGIONS[r["region_code"]]
        elif r["region_code"] == NATIONAL_CODE:
            r["region_name"] = NATIONAL_NAME

    regional = filter_records(all_records, allowed_geos=set(NUTS2_REGIONS.keys()))
    national = filter_records(all_records, allowed_geos={NATIONAL_CODE})

    regional, regional_dupes = dedupe_records(regional)
    national, national_dupes = dedupe_records(national)
    if regional_dupes:
        print(f"[eurostat] WARNING: removed {len(regional_dupes)} duplicate regional records (kept first).")
    if national_dupes:
        print(f"[eurostat] WARNING: removed {len(national_dupes)} duplicate national records (kept first).")

    validation = validate_records(regional, national)
    validation["dataset"] = DATASET
    validation["source"] = SOURCE
    validation["endpoint"] = BASE_URL
    validation["filters"] = {**BASE_PARAMS, "geo": geos, "time": YEARS, "month": MONTHS}
    validation["extraction_date"] = extraction_date
    validation["regional_duplicates_removed"] = len(regional_dupes)
    validation["national_duplicates_removed"] = len(national_dupes)
    validation["notes"] = [
        "Overnight stays only (tour_occ_nin2m). Tourist arrivals are not included.",
        "National aggregate (RO) is stored separately and must not be added to NUTS2 totals.",
        "Missing values are preserved as null; never converted to zero.",
        "Regional-vs-national differences are reported, not force-reconciled."
    ]

    raw_payload = {
        "metadata": {
            "dataset": DATASET,
            "source": SOURCE,
            "endpoint": BASE_URL,
            "extraction_date": extraction_date,
            "filters": {**BASE_PARAMS, "geo": geos, "time": YEARS, "month": MONTHS},
            "expected_nuts2_observations": 384,
            "notes": validation["notes"],
        },
        "jsonstat": jsonstat,
        "parsed": {
            "regional_records": regional,
            "national_records": national,
        },
        "validation": validation,
    }

    write_raw(raw_payload)
    # Save processed as NUTS2 rows + national rows, clearly identified by geo_level/region_code.
    write_processed(regional + national)
    write_validation(validation)

    print(f"[eurostat] Raw saved: {RAW_FILE}")
    print(f"[eurostat] Processed CSV saved: {PROCESSED_FILE}")
    print(f"[eurostat] Validation saved: {VALIDATION_FILE}")
    print(f"[eurostat] Regional observations: {len(regional)} (expected 384)")
    print(f"[eurostat] National observations: {len(national)} (expected 48)")
    print(f"[eurostat] Missing regional values: {validation['missing_value_rows_count']}")
    print(f"[eurostat] Validation OK: {validation['ok']}")
    if validation["issues"]:
        print("[eurostat] ISSUES:")
        for issue in validation["issues"]:
            print(f"  - {issue}")
    if validation["warnings"]:
        print("[eurostat] WARNINGS:")
        for warning in validation["warnings"]:
            print(f"  - {warning}")
    print("[eurostat] Regional totals by year:")
    for row in validation["regional_totals_by_year"]:
        print(f"  - {row['year']}: {row['overnight_stays_sum']} (missing={row['missing_observations']})")
    print("[eurostat] National totals by year:")
    for row in validation["national_totals_by_year"]:
        print(f"  - {row['year']}: {row['overnight_stays_sum']} (missing={row['missing_observations']})")
    print("[eurostat] Annual regional-vs-national reconciliation:")
    for row in validation["annual_reconciliation_regional_vs_national"]:
        print(f"  - {row['year']}: regional={row['regional_sum']} national={row['national_sum']} diff={row['difference_regional_minus_national']} pct={row['difference_pct_of_national']}")

    return 0 if validation["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
