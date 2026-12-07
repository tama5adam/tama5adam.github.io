#!/usr/bin/env python3
"""Download and process INS TEMPO county tourism data for Romania, 2022-2025.

Tables:
- TUR104F: monthly arrivals by accommodation type and tourist type
- TUR104H: monthly arrivals by establishment type
- TUR105G: monthly overnight stays by tourist type
- TUR105H: monthly overnight stays by establishment type
- TUR103E: monthly accommodation capacity in function

Real data only. Missing observations are preserved as blank values.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
import unicodedata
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
RAW_DIR = ROOT / "data" / "raw" / "insse"
PROCESSED_DIR = ROOT / "data" / "processed" / "insse"
PROCESSED_FILE = PROCESSED_DIR / "tourism_county_monthly.csv"
VALIDATION_FILE = PROCESSED_DIR / "tourism_county_monthly.validation.json"

BASE_URL = os.environ.get("TEMPO_BASE_URL", "http://statistici.insse.ro:8077/tempo-ins/")
SOURCE = "INS TEMPO"
YEARS = [2022, 2023, 2024, 2025]
MONTHS = list(range(1, 13))
REQUEST_SPACING = float(os.environ.get("TEMPO_REQUEST_SPACING", "0.5"))
PIVOT_TIMEOUT = int(os.environ.get("TEMPO_TIMEOUT", "120"))
PIVOT_ATTEMPTS = int(os.environ.get("TEMPO_ATTEMPTS", "4"))

COUNTY_LABEL_TO_CODE = {
    "Alba": "AB",
    "Arad": "AR",
    "Arges": "AG",
    "Bacau": "BC",
    "Bihor": "BH",
    "Bistrita-Nasaud": "BN",
    "Botosani": "BT",
    "Brasov": "BV",
    "Braila": "BR",
    "Buzau": "BZ",
    "Caras-Severin": "CS",
    "Calarasi": "CL",
    "Cluj": "CJ",
    "Constanta": "CT",
    "Covasna": "CV",
    "Dambovita": "DB",
    "Dolj": "DJ",
    "Galati": "GL",
    "Giurgiu": "GR",
    "Gorj": "GJ",
    "Harghita": "HR",
    "Hunedoara": "HD",
    "Ialomita": "IL",
    "Iasi": "IS",
    "Ilfov": "IF",
    "Maramures": "MM",
    "Mehedinti": "MH",
    "Mures": "MS",
    "Neamt": "NT",
    "Olt": "OT",
    "Prahova": "PH",
    "Satu Mare": "SM",
    "Salaj": "SJ",
    "Sibiu": "SB",
    "Suceava": "SV",
    "Teleorman": "TR",
    "Timis": "TM",
    "Tulcea": "TL",
    "Vaslui": "VS",
    "Valcea": "VL",
    "Vrancea": "VN",
    "Municipiul Bucuresti": "B",
}

COUNTY_ID_TO_CODE = {
    3064: "AB",
    3065: "AR",
    3066: "AG",
    3067: "BC",
    3068: "BH",
    3069: "BN",
    3070: "BT",
    3071: "BV",
    3072: "BR",
    3073: "BZ",
    3074: "CS",
    3105: "CL",
    3075: "CJ",
    3076: "CT",
    3077: "CV",
    3078: "DB",
    3079: "DJ",
    3080: "GL",
    3106: "GR",
    3081: "GJ",
    3082: "HR",
    3083: "HD",
    3084: "IL",
    3085: "IS",
    3086: "IF",
    3087: "MM",
    3088: "MH",
    3089: "MS",
    3090: "NT",
    3091: "OT",
    3092: "PH",
    3093: "SM",
    3094: "SJ",
    3095: "SB",
    3096: "SV",
    3097: "TR",
    3098: "TM",
    3099: "TL",
    3100: "VS",
    3101: "VL",
    3102: "VN",
    3104: "B",
}

NUTS2_ID_TO_CODE = {
    5726: "RO11",
    5727: "RO12",
    5721: "RO21",
    5722: "RO22",
    5723: "RO31",
    5728: "RO32",
    5724: "RO41",
    5725: "RO42",
}

NUTS2_LABEL_TO_CODE = {
    "Regiunea NORD-VEST": "RO11",
    "Regiunea CENTRU": "RO12",
    "Regiunea NORD-EST": "RO21",
    "Regiunea SUD-EST": "RO22",
    "Regiunea SUD-MUNTENIA": "RO31",
    "Regiunea BUCURESTI - ILFOV": "RO32",
    "Regiunea SUD-VEST OLTENIA": "RO41",
    "Regiunea VEST": "RO42",
}

COUNTY_TO_NUTS2 = {
    "AB": "RO12",
    "AR": "RO42",
    "AG": "RO31",
    "BC": "RO21",
    "BH": "RO11",
    "BN": "RO11",
    "BT": "RO21",
    "BV": "RO12",
    "BR": "RO22",
    "BZ": "RO22",
    "CS": "RO42",
    "CL": "RO31",
    "CJ": "RO11",
    "CT": "RO22",
    "CV": "RO12",
    "DB": "RO31",
    "DJ": "RO41",
    "GL": "RO22",
    "GR": "RO31",
    "GJ": "RO41",
    "HR": "RO12",
    "HD": "RO42",
    "IL": "RO31",
    "IS": "RO21",
    "IF": "RO32",
    "MM": "RO11",
    "MH": "RO41",
    "MS": "RO12",
    "NT": "RO21",
    "OT": "RO41",
    "PH": "RO31",
    "SM": "RO11",
    "SJ": "RO11",
    "SB": "RO12",
    "SV": "RO21",
    "TR": "RO31",
    "TM": "RO42",
    "TL": "RO22",
    "VS": "RO21",
    "VL": "RO41",
    "VN": "RO22",
    "B": "RO32",
}

ROMANIAN_MONTHS = {
    "ianuarie": 1, "februarie": 2, "martie": 3, "aprilie": 4, "mai": 5,
    "iunie": 6, "iulie": 7, "august": 8, "septembrie": 9, "octombrie": 10,
    "noiembrie": 11, "decembrie": 12,
}

TOURIST_LABEL_TO_TYPE = {
    "Total": "total",
    "Romani": "domestic",
    "Straini": "foreign",
}


def _strip_diacritics(text: str) -> str:
    return "".join(
        ch for ch in unicodedata.normalize("NFD", str(text))
        if unicodedata.category(ch) != "Mn"
    )


def _norm_label(text: str) -> str:
    return _strip_diacritics(text).strip().lower()


COUNTY_LABEL_NORM = {_norm_label(k): v for k, v in COUNTY_LABEL_TO_CODE.items()}
NUTS2_LABEL_NORM = {_norm_label(k): v for k, v in NUTS2_LABEL_TO_CODE.items()}


def _parse_time_label(label: str) -> tuple[int, int] | None:
    parts = str(label).strip().split()
    if len(parts) < 3 or parts[0].lower() != "luna":
        return None
    month = ROMANIAN_MONTHS.get(parts[1].lower())
    try:
        year = int(parts[2])
    except ValueError:
        return None
    if month is None:
        return None
    return year, month

TABLES = {
    "TUR104F": {
        "indicator": "arrivals",
        "unit": "Persons",
        "geo_dim": 3,
        "time_dim": 4,
        "um_dim": 5,
        "um_id": 9685,
        "fixed": {1: [9148], 2: [9180, 9181, 9182]},
        "tourist_types": {9180: "total", 9181: "domestic", 9182: "foreign"},
        "include_nuts2": True,
    },
    "TUR104H": {
        "indicator": "arrivals_by_establishment",
        "unit": "Persons",
        "geo_dim": 2,
        "time_dim": 4,
        "um_dim": 5,
        "um_id": 9685,
        "fixed": {1: [9148], 3: [112]},
        "tourist_types": {None: "total"},
        "include_nuts2": False,
    },
    "TUR105G": {
        "indicator": "overnight_stays",
        "unit": "Number",
        "geo_dim": 3,
        "time_dim": 4,
        "um_dim": 5,
        "um_id": 9669,
        "fixed": {1: [9148], 2: [9180, 9181, 9182]},
        "tourist_types": {9180: "total", 9181: "domestic", 9182: "foreign"},
        "include_nuts2": True,
    },
    "TUR105H": {
        "indicator": "overnight_stays_by_establishment",
        "unit": "Number",
        "geo_dim": 2,
        "time_dim": 4,
        "um_dim": 5,
        "um_id": 9669,
        "fixed": {1: [9148], 3: [112]},
        "tourist_types": {None: "total"},
        "include_nuts2": False,
    },
    "TUR103E": {
        "indicator": "accommodation_capacity_beds_days",
        "unit": "beds-days",
        "geo_dim": 2,
        "time_dim": 3,
        "um_dim": 4,
        "um_id": 9683,
        "fixed": {1: [9148]},
        "tourist_types": {None: "total"},
        "include_nuts2": True,
    },
}


class DownloadError(RuntimeError):
    pass


def _require_requests() -> None:
    if requests is None:
        raise DownloadError(
            "The 'requests' package is required but not installed. "
            f"Import error: {_REQUESTS_IMPORT_ERROR}. Install with: python3 -m pip install requests"
        )


def fetch_metadata(code: str, timeout: int = 30) -> dict[str, Any]:
    _require_requests()
    url = f"{BASE_URL}matrix/{code}"
    try:
        resp = requests.get(url, timeout=timeout)
    except requests.exceptions.RequestException as exc:
        raise DownloadError(f"HTTP/request error fetching metadata for {code}: {exc}") from exc
    if resp.status_code != 200:
        raise DownloadError(f"Metadata error HTTP {resp.status_code} for {code}: {resp.text[:500]}")
    try:
        data = resp.json()
    except ValueError as exc:
        raise DownloadError(f"Metadata for {code} was not JSON: {resp.text[:500]}") from exc
    for key in ("matrixName", "dimensionsMap", "details"):
        if key not in data:
            raise DownloadError(f"Metadata for {code} missing '{key}'")
    return data


def month_option_ids(meta: dict[str, Any], time_dim: int) -> dict[int, int]:
    options = meta["dimensionsMap"][time_dim - 1]["options"]
    out: dict[int, int] = {}
    for opt in options:
        label = str(opt.get("label", ""))
        for year in YEARS:
            for month in MONTHS:
                names = {
                    1: "ianuarie",
                    2: "februarie",
                    3: "martie",
                    4: "aprilie",
                    5: "mai",
                    6: "iunie",
                    7: "iulie",
                    8: "august",
                    9: "septembrie",
                    10: "octombrie",
                    11: "noiembrie",
                    12: "decembrie",
                }
                if label.lower() == f"luna {names[month]} {year}":
                    out[(year, month)] = int(opt["nomItemId"])
    return out


def build_query(code: str, meta: dict[str, Any], year: int) -> tuple[str, dict[int, int]]:
    cfg = TABLES[code]
    ids_by_dim: dict[int, list[int]] = {}
    for dim, values in cfg["fixed"].items():
        ids_by_dim[dim] = list(values)
    geo_dim = cfg["geo_dim"]
    geo_ids = list(COUNTY_ID_TO_CODE.keys())
    if cfg["include_nuts2"]:
        geo_ids += list(NUTS2_ID_TO_CODE.keys()) + [112]
    else:
        geo_ids += [112]
    ids_by_dim[geo_dim] = geo_ids
    month_ids = month_option_ids(meta, cfg["time_dim"])
    ids_by_dim[cfg["time_dim"]] = [month_ids[(year, m)] for m in MONTHS]
    ids_by_dim[cfg["um_dim"]] = [cfg["um_id"]]
    max_dim = len(meta["dimensionsMap"])
    parts = []
    for dim in range(1, max_dim + 1):
        parts.append(",".join(str(x) for x in ids_by_dim[dim]))
    return ":".join(parts), month_ids


def post_pivot(payload: dict[str, Any]) -> str:
    _require_requests()
    url = f"{BASE_URL}pivot"
    last = None
    for attempt in range(1, PIVOT_ATTEMPTS + 1):
        if attempt > 1:
            time.sleep(min(5 * (2 ** (attempt - 2)), 45))
        try:
            resp = requests.post(url, json=payload, timeout=PIVOT_TIMEOUT)
        except requests.exceptions.RequestException as exc:
            last = exc
            continue
        if resp.status_code >= 500:
            last = DownloadError(f"HTTP {resp.status_code} from pivot: {resp.text[:300]}")
            continue
        if resp.status_code != 200:
            raise DownloadError(f"HTTP {resp.status_code} from pivot: {resp.text[:500]}")
        if not resp.text.strip():
            last = DownloadError("pivot returned 200 with an empty body")
            continue
        return resp.text
    raise DownloadError(f"pivot failed after {PIVOT_ATTEMPTS} attempts: {last}")


def parse_value(raw: str) -> tuple[float | int | None, str]:
    text = str(raw).strip()
    if text == "":
        return None, "missing"
    if text.lower() == "c":
        return None, "confidential"
    try:
        value = float(text)
    except ValueError as exc:
        raise DownloadError(f"Non-numeric pivot value: {text!r}") from exc
    if value.is_integer():
        return int(value), "ok"
    return value, "ok"


def parse_pivot_csv(
    text: str,
    code: str,
    meta: dict[str, Any],
    year: int,
    month_ids: dict[int, int],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    cfg = TABLES[code]
    rows = list(csv.reader(text.splitlines(), delimiter=",", skipinitialspace=True))
    if not rows:
        return [], []
    expected_cols = len(meta["dimensionsMap"]) + 1
    records: list[dict[str, Any]] = []
    duplicates: list[dict[str, Any]] = []
    seen: set[tuple[str, str, int, int, str]] = set()
    for row in rows[1:]:
        if len(row) != expected_cols:
            raise DownloadError(
                f"{code} pivot row has {len(row)} columns, expected {expected_cols}: {row[:6]}"
            )
        values = [c.strip() for c in row]
        geo_label = values[cfg["geo_dim"] - 1]
        geo_norm = _norm_label(geo_label)
        county_code = COUNTY_LABEL_NORM.get(geo_norm, "")
        if county_code:
            geo_level = "county"
            nuts2_code = COUNTY_TO_NUTS2[county_code]
        else:
            nuts2_code = NUTS2_LABEL_NORM.get(geo_norm, "")
            if nuts2_code:
                county_code = ""
                geo_level = "nuts2"
            elif geo_label.upper() == "TOTAL":
                county_code = ""
                geo_level = "national"
                nuts2_code = ""
            else:
                continue
        parsed = _parse_time_label(values[cfg["time_dim"] - 1])
        if parsed is None:
            continue
        row_year, month = parsed
        if row_year not in YEARS or month not in MONTHS:
            continue
        if code in ("TUR104F", "TUR105G"):
            tourist_type = TOURIST_LABEL_TO_TYPE.get(values[1])
            if tourist_type is None:
                continue
        else:
            tourist_type = "total"
        value, status = parse_value(values[-1])
        key = (county_code or nuts2_code or "RO", geo_level, row_year, month, tourist_type)
        if key in seen:
            duplicates.append({"key": key, "row": values})
            continue
        seen.add(key)
        records.append(
            {
                "county_code": county_code,
                "nuts2_code": nuts2_code,
                "geo_level": geo_level,
                "year": row_year,
                "month": month,
                "indicator": f"{cfg['indicator']}_{tourist_type}",
                "value": value,
                "unit": cfg["unit"],
                "source": SOURCE,
                "dataset_code": code,
                "data_status": status,
                "extraction_date": datetime.now(timezone.utc).isoformat(),
                "geo_label": geo_label,
                "tourist_type": tourist_type,
            }
        )
    return records, duplicates


def expected_county_keys(code: str) -> list[tuple[str, str, int, int, str]]:
    cfg = TABLES[code]
    keys = []
    for county in sorted(COUNTY_TO_NUTS2):
        for year in YEARS:
            for month in MONTHS:
                for tourist_type in cfg["tourist_types"].values():
                    keys.append((county, "county", year, month, tourist_type))
    return keys


def fill_missing_counties(records: list[dict[str, Any]], code: str) -> tuple[list[dict[str, Any]], int]:
    cfg = TABLES[code]
    by_key = {(r["county_code"], r["geo_level"], r["year"], r["month"], r["tourist_type"]): r for r in records}
    filled = []
    missing = 0
    for county, geo_level, year, month, tourist_type in expected_county_keys(code):
        key = (county, geo_level, year, month, tourist_type)
        if key in by_key:
            filled.append(by_key[key])
        else:
            missing += 1
            filled.append(
                {
                    "county_code": county,
                    "nuts2_code": COUNTY_TO_NUTS2[county],
                    "geo_level": "county",
                    "year": year,
                    "month": month,
                    "indicator": f"{cfg['indicator']}_{tourist_type}",
                    "value": None,
                    "unit": cfg["unit"],
                    "source": SOURCE,
                    "dataset_code": code,
                    "data_status": "missing",
                    "extraction_date": datetime.now(timezone.utc).isoformat(),
                    "geo_label": "",
                    "tourist_type": tourist_type,
                }
            )
    return filled, missing


def download_table(code: str) -> dict[str, Any]:
    meta = fetch_metadata(code)
    all_records: list[dict[str, Any]] = []
    all_duplicates: list[dict[str, Any]] = []
    requests_log = []
    raw_responses = []
    for year in YEARS:
        enc, month_ids = build_query(code, meta, year)
        payload = {
            "encQuery": enc,
            "language": "ro",
            "matCode": code,
            "matMaxDim": meta["details"]["matMaxDim"],
            "matRegJ": meta["details"]["matRegJ"],
            "matUMSpec": meta["details"]["matUMSpec"],
        }
        requests_log.append({"year": year, "payload": payload})
        text = post_pivot(payload)
        raw_responses.append({"year": year, "csv": text})
        records, duplicates = parse_pivot_csv(text, code, meta, year, month_ids)
        all_records.extend(records)
        all_duplicates.extend(duplicates)
        if REQUEST_SPACING:
            time.sleep(REQUEST_SPACING)
    county_records, missing_count = fill_missing_counties(all_records, code)
    return {
        "dataset_code": code,
        "metadata": meta,
        "requests": requests_log,
        "raw_responses": raw_responses,
        "records": county_records + [r for r in all_records if r["geo_level"] != "county"],
        "duplicates": all_duplicates,
        "missing_county_observations": missing_count,
    }


def write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")


def write_processed(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fields = [
        "county_code",
        "nuts2_code",
        "geo_level",
        "year",
        "month",
        "indicator",
        "value",
        "unit",
        "source",
        "dataset_code",
        "data_status",
    ]
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for r in rows:
            writer.writerow({k: ("" if r.get(k) is None else r.get(k)) for k in fields})


def validate_tables(tables: dict[str, dict[str, Any]]) -> dict[str, Any]:
    issues: list[str] = []
    warnings: list[str] = []
    expected_counties = set(COUNTY_TO_NUTS2)
    county_rows = []
    for code, payload in tables.items():
        rows = [r for r in payload["records"] if r["geo_level"] == "county"]
        county_rows.extend(rows)
        present = {r["county_code"] for r in rows}
        if present != expected_counties:
            issues.append(f"{code}: county coverage mismatch. Missing={sorted(expected_counties - present)}")
        for r in rows:
            if r["nuts2_code"] != COUNTY_TO_NUTS2.get(r["county_code"]):
                issues.append(f"{code}: NUTS2 mapping mismatch for {r['county_code']}")
                break
        missing = sum(1 for r in rows if r["data_status"] == "missing")
        confidential = sum(1 for r in rows if r["data_status"] == "confidential")
        if missing:
            warnings.append(f"{code}: {missing} missing county observations kept as null")
        if confidential:
            warnings.append(f"{code}: {confidential} confidential county observations kept as null")
        if payload["duplicates"]:
            warnings.append(f"{code}: {len(payload['duplicates'])} duplicate rows ignored")
        expected = len(expected_counties) * len(YEARS) * len(MONTHS) * len(TABLES[code]["tourist_types"])
        if len(rows) != expected:
            issues.append(f"{code}: expected {expected} county rows, found {len(rows)}")
    keys = [(r["county_code"], r["year"], r["month"], r["indicator"]) for r in county_rows]
    if len(keys) != len(set(keys)):
        issues.append("Duplicate county/year/month/indicator keys found")
    by_indicator = {}
    for r in county_rows:
        by_indicator[r["indicator"]] = by_indicator.get(r["indicator"], 0) + 1
    return {
        "ok": not issues,
        "issues": issues,
        "warnings": warnings,
        "expected_counties": len(expected_counties),
        "actual_counties": len({r["county_code"] for r in county_rows}),
        "county_rows": len(county_rows),
        "rows_by_indicator": by_indicator,
        "missing_county_observations": sum(1 for r in county_rows if r["data_status"] == "missing"),
        "confidential_county_observations": sum(1 for r in county_rows if r["data_status"] == "confidential"),
        "duplicate_count": sum(len(p["duplicates"]) for p in tables.values()),
        "methodology_note": "Monthly INS data cover accommodation establishments with 10+ bed-places. 2021-2022 revised for apartments and rooms for rent. Do not mix with annual or Eurostat coverage.",
    }


def run(test: bool = False, resume: bool = False) -> int:
    if test:
        code = "TUR104F"
        meta = fetch_metadata(code)
        month_ids = month_option_ids(meta, TABLES[code]["time_dim"])
        first_county = next(iter(COUNTY_ID_TO_CODE))
        first_month = month_ids[(2022, 1)]
        parts = []
        for dim in range(1, len(meta["dimensionsMap"]) + 1):
            if dim == 1:
                parts.append("9148")
            elif dim == 2:
                parts.append("9180")
            elif dim == TABLES[code]["geo_dim"]:
                parts.append(str(first_county))
            elif dim == TABLES[code]["time_dim"]:
                parts.append(str(first_month))
            elif dim == TABLES[code]["um_dim"]:
                parts.append(str(TABLES[code]["um_id"]))
            else:
                parts.append("112")
        payload = {
            "encQuery": ":".join(parts),
            "language": "ro",
            "matCode": code,
            "matMaxDim": meta["details"]["matMaxDim"],
            "matRegJ": meta["details"]["matRegJ"],
            "matUMSpec": meta["details"]["matUMSpec"],
        }
        text = post_pivot(payload)
        records, duplicates = parse_pivot_csv(text, code, meta, 2022, month_ids)
        print(json.dumps({"rows": len(records), "duplicates": len(duplicates), "sample": records[:3]}, indent=2))
        return 0

    tables: dict[str, dict[str, Any]] = {}
    for code in TABLES:
        raw_path = RAW_DIR / f"{code}_2022_2025.json"
        if resume and raw_path.exists():
            print(f"Resuming: loading cached {code}...", file=sys.stderr)
            tables[code] = json.loads(raw_path.read_text(encoding="utf-8"))
            continue
        print(f"Downloading {code}...", file=sys.stderr)
        payload = download_table(code)
        tables[code] = payload
        write_json(raw_path, payload)
        time.sleep(REQUEST_SPACING)
    rows: list[dict[str, Any]] = []
    for code in TABLES:
        rows.extend(r for r in tables[code]["records"] if r["geo_level"] == "county")
    rows.sort(key=lambda r: (r["county_code"], r["year"], r["month"], r["indicator"]))
    write_processed(PROCESSED_FILE, rows)
    report = validate_tables(tables)
    report["tables"] = {
        code: {
            "records": len(p["records"]),
            "county_records": sum(1 for r in p["records"] if r["geo_level"] == "county"),
            "missing_county_observations": p["missing_county_observations"],
            "duplicates": len(p["duplicates"]),
        }
        for code, p in tables.items()
    }
    write_json(VALIDATION_FILE, report)
    print(
        f"Processed {len(rows)} county rows across {len(TABLES)} tables; "
        f"validation ok={report['ok']}; issues={len(report['issues'])}; warnings={len(report['warnings'])}"
    )
    return 0 if report["ok"] else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--resume", action="store_true", help="Skip tables whose raw JSON already exists")
    args = parser.parse_args(argv)
    try:
        return run(test=args.test, resume=args.resume)
    except DownloadError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())