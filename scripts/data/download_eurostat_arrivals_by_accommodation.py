#!/usr/bin/env python3
"""Download REAL Eurostat annual tourist arrivals by accommodation type.

Dataset: tour_occ_arn2
Indicator: arrivals (NR) by NUTS 2 region, year, residence and accommodation type.
Accommodation types: I551 (hotels), I552 (holiday/short-stay), I553 (camping),
and I551-I553 (combined total, kept separate for validation/comparison).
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
RAW_FILE = RAW_DIR / "tour_occ_arn2_by_accommodation_2022_2025.json"
PROCESSED_FILE = PROCESSED_DIR / "tourism_arrivals_by_accommodation.csv"
VALIDATION_FILE = PROCESSED_DIR / "tourism_arrivals_by_accommodation.validation.json"
COMBINED_FILE = PROCESSED_DIR / "tourism_arrivals_annual.csv"

DATASET = "tour_occ_arn2"
BASE_URL = f"https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{DATASET}"
SOURCE = "Eurostat"
UNIT = "NR"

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

RESIDENCES = ["TOTAL", "DOM", "FOR"]
RESIDENCE_LABELS = {"TOTAL": "Total", "DOM": "Domestic country", "FOR": "Foreign country"}

# Verified from dataset metadata.
ACCOMMODATION_TYPES = ["I551", "I552", "I553", "I551-I553"]
ACCOMMODATION_LABELS = {
    "I551": "Hotels and similar accommodation",
    "I552": "Holiday and other short-stay accommodation",
    "I553": "Camping grounds, recreational vehicle parks and trailer parks",
    "I551-I553": "Combined total (I551-I553)",
}

BASE_PARAMS = {"format": "JSON", "lang": "EN", "freq": "A", "unit": UNIT}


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
    for nace in ACCOMMODATION_TYPES:
        params.append(("nace_r2", nace))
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
        raise DownloadError(f"Eurostat API error HTTP {resp.status_code} for geos={geos}. Response: {payload}")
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


def parse_jsonstat(data: dict[str, Any], *, geo_level: str) -> list[dict[str, Any]]:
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
            return values[linear_index] if 0 <= linear_index < len(values) else None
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
        accommodation = coords.get("nace_r2")
        if not geo or not time or not residence or not accommodation:
            continue
        try:
            year = int(time)
        except ValueError:
            continue
        if residence not in RESIDENCES or accommodation not in ACCOMMODATION_TYPES:
            continue
        raw_val = get_value_at(linear)
        data_status = "ok"
        if raw_val is None or (isinstance(raw_val, str) and raw_val.strip() == ""):
            arrivals = None
            data_status = "missing"
        elif isinstance(raw_val, (int, float)):
            arrivals = raw_val
        else:
            try:
                arrivals = float(raw_val)
                if arrivals.is_integer():
                    arrivals = int(arrivals)
            except Exception as exc:
                raise DownloadError(f"Non-numeric observation value at index {linear}: {raw_val!r}") from exc
        records.append(
            {
                "region_code": geo,
                "region_name": labels.get("geo", {}).get(geo, NUTS2_REGIONS.get(geo, NATIONAL_NAME if geo == NATIONAL_CODE else geo)),
                "geo_level": geo_level,
                "year": year,
                "residence": residence,
                "residence_label": RESIDENCE_LABELS.get(residence, residence),
                "accommodation_type": accommodation,
                "accommodation_label": ACCOMMODATION_LABELS.get(accommodation, accommodation),
                "arrivals": arrivals,
                "unit": coords.get("unit", UNIT),
                "source": SOURCE,
                "dataset": DATASET,
                "data_status": data_status,
                "extraction_date": extraction_date,
            }
        )
    return records


def filter_records(records: list[dict[str, Any]], *, allowed_geos: set[str]) -> list[dict[str, Any]]:
    out = []
    for r in records:
        if r["region_code"] not in allowed_geos:
            continue
        if r["year"] not in YEARS or r["residence"] not in RESIDENCES:
            continue
        if r["accommodation_type"] not in ACCOMMODATION_TYPES:
            continue
        if r.get("unit") and r["unit"] != UNIT:
            continue
        if r.get("freq") and r["freq"] != "A":
            continue
        out.append(r)
    return out


def dedupe_records(records: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    seen: dict[tuple[str, int, str, str], dict[str, Any]] = {}
    duplicates = []
    for r in records:
        key = (r["region_code"], int(r["year"]), r["residence"], r["accommodation_type"])
        if key in seen:
            duplicates.append({"key": {"region_code": key[0], "year": key[1], "residence": key[2], "accommodation_type": key[3]}, "kept": seen[key], "duplicate": r})
            continue
        seen[key] = r
    out = sorted(seen.values(), key=lambda x: (x["region_code"], x["year"], RESIDENCES.index(x["residence"]), ACCOMMODATION_TYPES.index(x["accommodation_type"])))
    return out, duplicates


def _reconcile_residence(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_key: dict[tuple[str, int, str], dict[str, Any]] = {}
    for r in rows:
        by_key.setdefault((r["region_code"], int(r["year"]), r["accommodation_type"]), {})[r["residence"]] = r
    results = []
    for (region, year, accommodation), by_res in sorted(by_key.items()):
        total = by_res.get("TOTAL", {}).get("arrivals")
        dom = by_res.get("DOM", {}).get("arrivals")
        for_ = by_res.get("FOR", {}).get("arrivals")
        comparable = all(v is not None for v in (total, dom, for_))
        diff = (dom + for_) - total if comparable else None
        results.append({
            "region_code": region,
            "year": year,
            "accommodation_type": accommodation,
            "total": total,
            "domestic": dom,
            "foreign": for_,
            "comparable": comparable,
            "difference_domestic_plus_foreign_minus_total": diff,
            "difference_pct_of_total": (diff / total * 100.0) if comparable and total else None,
        })
    return results


def _load_combined(path: Path) -> dict[tuple[str, int, str], int | None]:
    if not path.exists():
        return {}
    out: dict[tuple[str, int, str], int | None] = {}
    with path.open(newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r.get("residence") not in RESIDENCES:
                continue
            val = r.get("arrivals", "")
            out[(r["region_code"], int(r["year"]), r["residence"])] = None if val == "" else int(val)
    return out


def validate_records(regional, national, duplicates, combined_path: Path) -> dict[str, Any]:
    issues, warnings = [], []
    expected_regions = set(NUTS2_REGIONS.keys())
    expected_keys = {(geo, year, res, acc) for geo in expected_regions for year in YEARS for res in RESIDENCES for acc in ACCOMMODATION_TYPES}
    actual_keys = {(r["region_code"], int(r["year"]), r["residence"], r["accommodation_type"]) for r in regional}
    missing_keys = sorted(expected_keys - actual_keys)
    extra_keys = sorted(actual_keys - expected_keys)
    if missing_keys:
        issues.append(f"Missing {len(missing_keys)} expected NUTS2 region/year/residence/accommodation combinations")
    if extra_keys:
        issues.append(f"Found {len(extra_keys)} unexpected NUTS2 combinations")
    if sorted({r["region_code"] for r in regional}) != sorted(expected_regions):
        issues.append("Region coverage mismatch")
    if sorted({int(r["year"]) for r in regional}) != YEARS:
        issues.append("Year coverage mismatch")
    if sorted({r["residence"] for r in regional}) != sorted(RESIDENCES):
        issues.append("Residence coverage mismatch")
    if sorted({r["accommodation_type"] for r in regional}) != sorted(ACCOMMODATION_TYPES):
        issues.append("Accommodation coverage mismatch")

    missing_values = [r for r in regional if r["arrivals"] is None]
    if missing_values:
        warnings.append(f"{len(missing_values)} regional observations have missing arrivals (kept as null)")
    expected_national_keys = {(NATIONAL_CODE, year, res, acc) for year in YEARS for res in RESIDENCES for acc in ACCOMMODATION_TYPES}
    actual_national_keys = {(r["region_code"], int(r["year"]), r["residence"], r["accommodation_type"]) for r in national}
    missing_national = sorted(expected_national_keys - actual_national_keys)
    extra_national = sorted(actual_national_keys - expected_national_keys)
    if missing_national:
        issues.append(f"Missing {len(missing_national)} expected national combinations")
    if extra_national:
        issues.append(f"Found {len(extra_national)} unexpected national records")
    missing_national_values = [r for r in national if r["arrivals"] is None]
    if missing_national_values:
        warnings.append(f"{len(missing_national_values)} national observations have missing arrivals (kept as null)")
    if duplicates:
        warnings.append(f"{len(duplicates)} duplicate region/year/residence/accommodation records removed")

    residence_reconciliation = _reconcile_residence(regional + national)
    mismatches = [r for r in residence_reconciliation if r["comparable"] and r["difference_domestic_plus_foreign_minus_total"] not in (0, 0.0)]
    if mismatches:
        issues.append(f"{len(mismatches)} rows fail domestic+foreign=total reconciliation")

    combined = _load_combined(combined_path)
    combined_comparison = []
    combined_mismatches = []
    for r in regional + national:
        if r["accommodation_type"] != "I551-I553":
            continue
        key = (r["region_code"], int(r["year"]), r["residence"])
        existing = combined.get(key)
        comparable = existing is not None and r["arrivals"] is not None
        diff = (r["arrivals"] - existing) if comparable else None
        item = {
            "region_code": r["region_code"],
            "year": r["year"],
            "residence": r["residence"],
            "new_combined": r["arrivals"],
            "existing_combined": existing,
            "comparable": comparable,
            "difference_new_minus_existing": diff,
        }
        combined_comparison.append(item)
        if comparable and diff not in (0, 0.0):
            combined_mismatches.append(item)
    if combined_mismatches:
        issues.append(f"{len(combined_mismatches)} combined I551-I553 rows differ from existing arrivals dataset")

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
        "missing_value_rows_count": len(missing_values),
        "missing_value_rows": [{"region_code": r["region_code"], "year": r["year"], "residence": r["residence"], "accommodation_type": r["accommodation_type"]} for r in missing_values],
        "residence_reconciliation_mismatches": mismatches,
        "combined_comparison": combined_comparison,
        "combined_comparison_mismatches": combined_mismatches,
        "notes": [
            "Individual I551/I552/I553 categories are not added together to reconstruct the combined I551-I553 category.",
            "The combined I551-I553 rows are retained separately and compared against the existing arrivals dataset.",
        ],
    }


def write_raw(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")


def write_processed(path: Path, regional, national) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = ["region_code", "geo_level", "year", "residence", "accommodation_type", "arrivals", "unit", "source", "data_status"]
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for r in regional + national:
            writer.writerow({
                "region_code": r["region_code"],
                "geo_level": r["geo_level"],
                "year": r["year"],
                "residence": r["residence"],
                "accommodation_type": r["accommodation_type"],
                "arrivals": "" if r["arrivals"] is None else r["arrivals"],
                "unit": r["unit"],
                "source": r["source"],
                "data_status": r["data_status"],
            })


def write_validation(path: Path, report: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    geos = list(NUTS2_REGIONS.keys()) + [NATIONAL_CODE]
    try:
        data = fetch_jsonstat(geos)
        records = parse_jsonstat(data, geo_level="nuts2")
        records = filter_records(records, allowed_geos=set(geos))
        for r in records:
            r["geo_level"] = "national" if r["region_code"] == NATIONAL_CODE else "nuts2"
            r["freq"] = "A"
        regional = [r for r in records if r["geo_level"] == "nuts2"]
        national = [r for r in records if r["geo_level"] == "national"]
        regional, dup_reg = dedupe_records(regional)
        national, dup_nat = dedupe_records(national)
        report = validate_records(regional, national, dup_reg + dup_nat, COMBINED_FILE)
        write_raw(RAW_FILE, {
            "dataset": DATASET,
            "dataset_title": data.get("label"),
            "source": SOURCE,
            "api_endpoint": BASE_URL,
            "request_parameters": _build_params(geos),
            "downloaded_at": datetime.now(timezone.utc).isoformat(),
            "extraction_date": regional[0]["extraction_date"] if regional else None,
            "unit": UNIT,
            "accommodation_types": ACCOMMODATION_TYPES,
            "residences": RESIDENCES,
            "years": YEARS,
            "geos": geos,
            "jsonstat": data,
            "records": regional + national,
            "validation": report,
        })
        write_processed(PROCESSED_FILE, regional, national)
        write_validation(VALIDATION_FILE, report)
    except DownloadError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(f"Accommodation arrivals: {len(regional)} NUTS2 + {len(national)} national records; validation ok={report['ok']}; issues={len(report['issues'])}; warnings={len(report['warnings'])}")
    if report["issues"]:
        for issue in report["issues"]:
            print(f"  ISSUE: {issue}", file=sys.stderr)
    if report["warnings"]:
        for warning in report["warnings"]:
            print(f"  WARNING: {warning}", file=sys.stderr)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())