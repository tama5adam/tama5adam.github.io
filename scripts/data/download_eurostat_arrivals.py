#!/usr/bin/env python3
"""Download REAL Eurostat annual tourist arrivals (tour_occ_arn2).

Dataset: Arrivals at tourist accommodation establishments by NUTS 2 region.
Source: Eurostat Statistics API (JSON-stat 2.0)
Indicator: tourist arrivals (number) only.

This script downloads real data only. Missing values are preserved as null.
No mock/simulated data is generated.
"""

from __future__ import annotations

import csv
import json
import sys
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
RAW_FILE = RAW_DIR / "tour_occ_arn2_2022_2025.json"
PROCESSED_FILE = PROCESSED_DIR / "tourism_arrivals_annual.csv"
VALIDATION_FILE = PROCESSED_DIR / "tourism_arrivals_annual.validation.json"

DATASET = "tour_occ_arn2"
BASE_URL = f"https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{DATASET}"
SOURCE = "Eurostat"
UNIT = "NR"  # number of arrivals
UNIT_LABEL = "Number"

YEARS = [2022, 2023, 2024, 2025]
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

# Verified from dataset metadata: c_resid categories are DOM, FOR, TOTAL.
RESIDENCES = ["TOTAL", "DOM", "FOR"]
RESIDENCE_LABELS = {
    "TOTAL": "Total",
    "DOM": "Domestic country",
    "FOR": "Foreign country",
}

# Verified from dataset metadata: nace_r2 I551-I553 covers all tourist
# accommodation establishments (hotels; holiday/short-stay; camping/RV parks).
BASE_PARAMS = {
    "format": "JSON",
    "lang": "EN",
    "freq": "A",
    "unit": UNIT,
    "nace_r2": "I551-I553",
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
    params: list[tuple[str, str]] = []
    for k, v in BASE_PARAMS.items():
        params.append((k, str(v)))
    for geo in geos:
        params.append(("geo", geo))
    for year in YEARS:
        params.append(("time", str(year)))
    for residence in RESIDENCES:
        params.append(("c_resid", residence))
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

    content_type = resp.headers.get("Content-Type", "")
    body_text = resp.text
    if resp.status_code != 200:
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

    if isinstance(data, dict) and data.get("error"):
        raise DownloadError(f"Eurostat API returned error payload: {data.get('error')}")

    for key in ("id", "size", "dimension", "value"):
        if key not in data:
            raise DownloadError(f"Response is not JSON-stat (missing '{key}'). Keys: {list(data.keys())}")
    return data


def _dim_categories(dim: dict[str, Any]) -> list[str]:
    category = dim.get("category", {})
    index = category.get("index", {})
    labels = category.get("label", {})
    if isinstance(index, list):
        return [str(x) for x in index]
    if isinstance(index, dict):
        return [code for code, _pos in sorted(index.items(), key=lambda kv: kv[1])]
    if isinstance(labels, dict) and labels:
        return sorted([str(k) for k in labels.keys()])
    raise DownloadError(f"Cannot determine dimension categories: {dim.keys()}")


def parse_jsonstat_arrivals(data: dict[str, Any], *, geo_level: str) -> list[dict[str, Any]]:
    """Parse JSON-stat observations into flat arrival records.

    Uses dimension ids/sizes/indexes; does not assume ordering.
    Missing values are preserved as None and marked data_status=missing.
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

    multipliers = [1] * len(sizes)
    for i in range(len(sizes) - 2, -1, -1):
        multipliers[i] = multipliers[i + 1] * sizes[i + 1]
    total = 1
    for s in sizes:
        total *= s

    values = data.get("value")

    def get_value_at(linear_index: int) -> Any:
        if isinstance(values, dict):
            if str(linear_index) in values:
                return values[str(linear_index)]
            if linear_index in values:
                return values[linear_index]
            return None
        if isinstance(values, list):
            if 0 <= linear_index < len(values):
                return values[linear_index]
            return None
        raise DownloadError(f"Unsupported JSON-stat value type: {type(values)}")

    records: list[dict[str, Any]] = []
    extraction_date = datetime.now(timezone.utc).isoformat()
    for linear in range(total):
        coords: dict[str, str] = {}
        rem = linear
        for i, dim_id in enumerate(ids):
            pos = rem // multipliers[i]
            rem = rem % multipliers[i]
            cats = categories[dim_id]
            coords[dim_id] = str(cats[pos]) if pos < len(cats) else f"__INDEX_{pos}__"

        geo = coords.get("geo")
        time = coords.get("time")
        residence = coords.get("c_resid")
        if not geo or not time or not residence:
            continue
        try:
            year = int(time)
        except ValueError:
            continue
        if residence not in RESIDENCES:
            continue

        raw_val = get_value_at(linear)
        if raw_val is None:
            arrivals = None
            data_status = "missing"
        else:
            if isinstance(raw_val, (int, float)):
                arrivals = raw_val
            elif isinstance(raw_val, str) and raw_val.strip() == "":
                arrivals = None
                data_status = "missing"
            else:
                try:
                    arrivals = float(raw_val)
                    if arrivals.is_integer():
                        arrivals = int(arrivals)
                except Exception as exc:
                    raise DownloadError(f"Non-numeric observation value at index {linear}: {raw_val!r}") from exc
            if raw_val is not None and not (isinstance(raw_val, str) and raw_val.strip() == ""):
                data_status = "ok"

        geo_label = labels.get("geo", {}).get(geo, "")
        records.append(
            {
                "region_code": geo,
                "region_name": geo_label or NUTS2_REGIONS.get(geo) or (NATIONAL_NAME if geo == NATIONAL_CODE else geo),
                "geo_level": geo_level,
                "year": year,
                "residence": residence,
                "residence_label": RESIDENCE_LABELS.get(residence, residence),
                "arrivals": arrivals,
                "unit": coords.get("unit", UNIT),
                "source": SOURCE,
                "dataset": DATASET,
                "data_status": data_status,
                "extraction_date": extraction_date,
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
        if r.get("residence") not in RESIDENCES:
            continue
        if r.get("c_resid") and r["c_resid"] not in RESIDENCES:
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
        key = (r["region_code"], int(r["year"]), r["residence"])
        if key in seen:
            duplicates.append({"key": {"region_code": key[0], "year": key[1], "residence": key[2]}, "kept": seen[key], "duplicate": r})
            continue
        seen[key] = r
    out = sorted(seen.values(), key=lambda x: (x["region_code"], x["year"], RESIDENCES.index(x["residence"])))
    return out, duplicates


def _reconcile_residence(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_key: dict[tuple[str, int], dict[str, Any]] = {}
    for r in rows:
        by_key.setdefault((r["region_code"], int(r["year"])), {})[r["residence"]] = r
    results = []
    for (region, year), by_res in sorted(by_key.items()):
        total = by_res.get("TOTAL", {}).get("arrivals")
        dom = by_res.get("DOM", {}).get("arrivals")
        for_ = by_res.get("FOR", {}).get("arrivals")
        comparable = all(v is not None for v in (total, dom, for_))
        diff = None
        diff_pct = None
        if comparable:
            diff = (dom + for_) - total
            diff_pct = (diff / total * 100.0) if total else None
        results.append(
            {
                "region_code": region,
                "year": year,
                "total": total,
                "domestic": dom,
                "foreign": for_,
                "comparable": comparable,
                "difference_domestic_plus_foreign_minus_total": diff,
                "difference_pct_of_total": diff_pct,
            }
        )
    return results


def validate_records(
    regional: list[dict[str, Any]],
    national: list[dict[str, Any]],
    duplicates: list[dict[str, Any]],
) -> dict[str, Any]:
    issues: list[str] = []
    warnings: list[str] = []

    expected_regions = set(NUTS2_REGIONS.keys())
    expected_keys = {(geo, year, res) for geo in expected_regions for year in YEARS for res in RESIDENCES}
    actual_keys = {(r["region_code"], int(r["year"]), r["residence"]) for r in regional}
    missing_keys = sorted(expected_keys - actual_keys)
    extra_keys = sorted(actual_keys - expected_keys)
    if missing_keys:
        issues.append(f"Missing {len(missing_keys)} expected NUTS2 region/year/residence combinations")
    if extra_keys:
        issues.append(f"Found {len(extra_keys)} unexpected NUTS2 region/year/residence combinations")

    regions_present = sorted({r["region_code"] for r in regional})
    years_present = sorted({int(r["year"]) for r in regional})
    residences_present = sorted({r["residence"] for r in regional})
    if regions_present != sorted(expected_regions):
        issues.append(f"Region coverage mismatch. Present={regions_present}")
    if years_present != YEARS:
        issues.append(f"Year coverage mismatch. Present={years_present}")
    if residences_present != sorted(RESIDENCES):
        issues.append(f"Residence coverage mismatch. Present={residences_present}")

    missing_value_rows = [r for r in regional if r["arrivals"] is None]
    if missing_value_rows:
        warnings.append(f"{len(missing_value_rows)} regional observations have missing arrivals (kept as null)")

    expected_national_keys = {(NATIONAL_CODE, year, res) for year in YEARS for res in RESIDENCES}
    actual_national_keys = {(r["region_code"], int(r["year"]), r["residence"]) for r in national}
    missing_national = sorted(expected_national_keys - actual_national_keys)
    extra_national = sorted(actual_national_keys - expected_national_keys)
    if missing_national:
        issues.append(f"Missing {len(missing_national)} expected national region/year/residence combinations")
    if extra_national:
        issues.append(f"Found {len(extra_national)} unexpected national records")
    missing_national_values = [r for r in national if r["arrivals"] is None]
    if missing_national_values:
        warnings.append(f"{len(missing_national_values)} national observations have missing arrivals (kept as null)")

    if duplicates:
        warnings.append(f"{len(duplicates)} duplicate region/year/residence records removed")

    residence_reconciliation = _reconcile_residence(regional + national)
    non_comparable = [r for r in residence_reconciliation if not r["comparable"]]
    if non_comparable:
        warnings.append(f"{len(non_comparable)} region/year rows lack all TOTAL/DOM/FOR values for reconciliation")
    mismatches = [r for r in residence_reconciliation if r["comparable"] and r["difference_domestic_plus_foreign_minus_total"] not in (0, 0.0)]
    if mismatches:
        issues.append(f"{len(mismatches)} region/year rows fail domestic+foreign=total reconciliation")

    regional_totals_by_year_res = {}
    for res in RESIDENCES:
        for year in YEARS:
            vals = [r["arrivals"] for r in regional if r["year"] == year and r["residence"] == res and r["arrivals"] is not None]
            regional_totals_by_year_res[f"{year}|{res}"] = {
                "year": year,
                "residence": res,
                "arrivals_sum": sum(vals),
                "observations": len(vals),
                "missing_observations": sum(1 for r in regional if r["year"] == year and r["residence"] == res and r["arrivals"] is None),
            }

    national_totals_by_year_res = {}
    for res in RESIDENCES:
        for year in YEARS:
            vals = [r["arrivals"] for r in national if r["year"] == year and r["residence"] == res and r["arrivals"] is not None]
            national_totals_by_year_res[f"{year}|{res}"] = {
                "year": year,
                "residence": res,
                "arrivals_sum": sum(vals),
                "observations": len(vals),
                "missing_observations": sum(1 for r in national if r["year"] == year and r["residence"] == res and r["arrivals"] is None),
            }

    reconciliation = []
    for res in RESIDENCES:
        for year in YEARS:
            reg = regional_totals_by_year_res[f"{year}|{res}"]
            nat = national_totals_by_year_res[f"{year}|{res}"]
            diff = reg["arrivals_sum"] - nat["arrivals_sum"]
            reconciliation.append(
                {
                    "year": year,
                    "residence": res,
                    "regional_sum": reg["arrivals_sum"],
                    "national_sum": nat["arrivals_sum"],
                    "regional_observations": reg["observations"],
                    "national_observations": nat["observations"],
                    "regional_missing_count": reg["missing_observations"],
                    "national_missing_count": nat["missing_observations"],
                    "difference_regional_minus_national": diff,
                    "difference_pct_of_national": (diff / nat["arrivals_sum"] * 100.0) if nat["arrivals_sum"] else None,
                    "comparable": reg["observations"] > 0 and nat["observations"] > 0,
                }
            )

    return {
        "ok": len(issues) == 0,
        "issues": issues,
        "warnings": warnings,
        "expected_nuts2_observations": len(expected_keys),
        "actual_nuts2_observations": len(actual_keys),
        "expected_national_observations": len(expected_national_keys),
        "actual_national_observations": len(actual_national_keys),
        "missing_nuts2_keys": [list(k) for k in missing_keys],
        "missing_national_keys": [list(k) for k in missing_national],
        "duplicate_count": len(duplicates),
        "duplicates": duplicates,
        "missing_value_rows_count": len(missing_value_rows),
        "missing_value_rows": [
            {"region_code": r["region_code"], "year": r["year"], "residence": r["residence"]}
            for r in missing_value_rows
        ],
        "regional_totals_by_year_residence": list(regional_totals_by_year_res.values()),
        "national_totals_by_year_residence": list(national_totals_by_year_res.values()),
        "residence_reconciliation": residence_reconciliation,
        "residence_reconciliation_mismatches": mismatches,
        "annual_reconciliation_regional_vs_national": reconciliation,
        "excel_extract_validation": {
            "performed": False,
            "reason": "No supplied Eurostat Excel extract was found in the repository for comparison.",
        },
    }


def write_raw(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")


def write_processed(path: Path, regional: list[dict[str, Any]], national: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = ["region_code", "geo_level", "year", "residence", "arrivals", "unit", "source", "data_status"]
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for r in regional + national:
            writer.writerow(
                {
                    "region_code": r["region_code"],
                    "geo_level": r["geo_level"],
                    "year": r["year"],
                    "residence": r["residence"],
                    "arrivals": "" if r["arrivals"] is None else r["arrivals"],
                    "unit": r["unit"],
                    "source": r["source"],
                    "data_status": r["data_status"],
                }
            )


def write_validation(path: Path, report: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    geos = list(NUTS2_REGIONS.keys()) + [NATIONAL_CODE]
    try:
        data = fetch_jsonstat(geos)
        records = parse_jsonstat_arrivals(data, geo_level="nuts2")
        allowed = set(geos)
        records = filter_records(records, allowed_geos=allowed)
        for r in records:
            r["geo_level"] = "national" if r["region_code"] == NATIONAL_CODE else "nuts2"
        regional = [r for r in records if r["geo_level"] == "nuts2"]
        national = [r for r in records if r["geo_level"] == "national"]
        regional, dup_reg = dedupe_records(regional)
        national, dup_nat = dedupe_records(national)
        duplicates = dup_reg + dup_nat
        report = validate_records(regional, national, duplicates)
        write_raw(
            RAW_FILE,
            {
                "dataset": DATASET,
                "dataset_title": data.get("label"),
                "source": SOURCE,
                "api_endpoint": BASE_URL,
                "request_parameters": _build_params(geos),
                "downloaded_at": datetime.now(timezone.utc).isoformat(),
                "extraction_date": regional[0]["extraction_date"] if regional else None,
                "unit": UNIT,
                "unit_label": UNIT_LABEL,
                "nace_r2": "I551-I553",
                "residences": RESIDENCES,
                "years": YEARS,
                "geos": geos,
                "jsonstat": data,
                "records": regional + national,
                "validation": report,
            },
        )
        write_processed(PROCESSED_FILE, regional, national)
        write_validation(VALIDATION_FILE, report)
    except DownloadError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(
        f"Arrivals: {len(regional)} NUTS2 + {len(national)} national records; "
        f"validation ok={report['ok']}; issues={len(report['issues'])}; warnings={len(report['warnings'])}"
    )
    if report["issues"]:
        for issue in report["issues"]:
            print(f"  ISSUE: {issue}", file=sys.stderr)
    if report["warnings"]:
        for warning in report["warnings"]:
            print(f"  WARNING: {warning}", file=sys.stderr)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())