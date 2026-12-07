#!/usr/bin/env python3
"""Download Eurostat NUTS3 county-level tourism nights and population.

Datasets:
- tour_occ_nin3: Nights spent at tourist accommodation by NUTS 3 (annual, 2020+)
- demo_r_pjanaggr3: Population on 1 January by NUTS 3 region
"""

from __future__ import annotations
import csv, json, sys, time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    import requests
except Exception as exc:
    requests = None
    _REQUESTS_IMPORT_ERROR = exc
else:
    _REQUESTS_IMPORT_ERROR = None

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "data" / "raw" / "eurostat"
PROCESSED_DIR = ROOT / "data" / "processed" / "eurostat"

# NUTS3 county codes (RO only)
COUNTY_NUTS3 = {
    "RO111": "BH", "RO112": "BN", "RO113": "CJ", "RO114": "MM", "RO115": "SM", "RO116": "SJ",
    "RO121": "AB", "RO122": "BV", "RO123": "CV", "RO124": "HR", "RO125": "MS", "RO126": "SB",
    "RO211": "BC", "RO212": "BT", "RO213": "IS", "RO214": "NT", "RO215": "SV", "RO216": "VS",
    "RO221": "BR", "RO222": "BZ", "RO223": "CT", "RO224": "GL", "RO225": "TL", "RO226": "VN",
    "RO311": "AG", "RO312": "CL", "RO313": "DB", "RO314": "GR", "RO315": "IL", "RO316": "PH", "RO317": "TR",
    "RO321": "B", "RO322": "IF",
    "RO411": "DJ", "RO412": "GJ", "RO413": "MH", "RO414": "OT", "RO415": "VL",
    "RO421": "AR", "RO422": "CS", "RO423": "HD", "RO424": "TM",
}

NUTS3_TO_NUTS2 = {
    "RO111": "RO11", "RO112": "RO11", "RO113": "RO11", "RO114": "RO11", "RO115": "RO11", "RO116": "RO11",
    "RO121": "RO12", "RO122": "RO12", "RO123": "RO12", "RO124": "RO12", "RO125": "RO12", "RO126": "RO12",
    "RO211": "RO21", "RO212": "RO21", "RO213": "RO21", "RO214": "RO21", "RO215": "RO21", "RO216": "RO21",
    "RO221": "RO22", "RO222": "RO22", "RO223": "RO22", "RO224": "RO22", "RO225": "RO22", "RO226": "RO22",
    "RO311": "RO31", "RO312": "RO31", "RO313": "RO31", "RO314": "RO31", "RO315": "RO31", "RO316": "RO31", "RO317": "RO31",
    "RO321": "RO32", "RO322": "RO32",
    "RO411": "RO41", "RO412": "RO41", "RO413": "RO41", "RO414": "RO41", "RO415": "RO41",
    "RO421": "RO42", "RO422": "RO42", "RO423": "RO42", "RO424": "RO42",
}

YEARS = [2022, 2023, 2024, 2025]


def _require_requests():
    if requests is None:
        raise RuntimeError(f"requests not available: {_REQUESTS_IMPORT_ERROR}")


def download_jsonstat(dataset, params):
    _require_requests()
    url = f"https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{dataset}"
    r = requests.get(url, params=params, timeout=120)
    r.raise_for_status()
    return r.json()


def parse_jsonstat(data, value_key="value"):
    """Parse Eurostat JSON-stat 2.0 into list of (geo, time, resid, value)."""
    dims = data["dimension"]
    geo_cat = dims["geo"]["category"]["index"]
    time_cat = dims["time"]["category"]["index"]
    # Optional dimensions
    resid_cat = dims.get("c_resid", {}).get("category", {}).get("index", {})
    unit_cat = dims.get("unit", {}).get("category", {}).get("index", {})
    # Build index lookups
    geo_ids = list(geo_cat.keys())
    time_ids = list(time_cat.keys())
    resid_ids = list(resid_cat.keys()) if resid_cat else [None]
    unit_ids = list(unit_cat.keys()) if unit_cat else [None]

    values = data.get("value", {})
    # size of each dimension
    sizes = data["size"]
    # dimension order
    dim_order = data["id"]
    # Build stride
    strides = [1]
    for s in reversed(sizes[1:]):
        strides.insert(0, strides[0] * s)
    # Actually compute properly
    # Map dimension name to its size index
    dim_size = {name: sizes[i] for i, name in enumerate(dim_order)}

    results = []
    for idx_str, val in values.items():
        idx = int(idx_str)
        # Decode flat index
        coords = {}
        remaining = idx
        for i, name in enumerate(dim_order):
            size = dim_size[name]
            # compute stride for this dim
            stride = 1
            for j in range(i + 1, len(dim_order)):
                stride *= dim_size[dim_order[j]]
            coord = remaining // stride
            remaining = remaining % stride
            coords[name] = coord

        geo_code = geo_ids[coords["geo"]]
        time_code = time_ids[coords["time"]]
        resid_code = resid_ids[coords["c_resid"]] if "c_resid" in coords and resid_ids[0] is not None else None
        unit_code = unit_ids[coords["unit"]] if "unit" in coords and unit_ids[0] is not None else None

        if geo_code not in COUNTY_NUTS3:
            continue
        results.append({
            "geo": geo_code,
            "county_code": COUNTY_NUTS3[geo_code],
            "nuts2_code": NUTS3_TO_NUTS2[geo_code],
            "time": time_code,
            "c_resid": resid_code,
            "unit": unit_code,
            "value": val,
        })
    return results


if __name__ == "__main__":
    # Download NUTS3 nights
    print("Downloading tour_occ_nin3 (NUTS3 nights)...")
    params = {
        "format": "JSON",
        "lang": "EN",
        "freq": "A",
        "c_resid": "TOTAL",
        "unit": "NR",
        "nace_r2": "I551-I553",
    }
    # Need to specify geo for all RO NUTS3
    for g in COUNTY_NUTS3:
        params.setdefault("geo", [])
    # Eurostat accepts multiple geo via repeated param
    import urllib.parse
    # Build URL with multiple geo params
    base = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/tour_occ_nin3"
    q = [("format", "JSON"), ("lang", "EN"), ("freq", "A"), ("c_resid", "TOTAL"), ("unit", "NR"), ("nace_r2", "I551-I553")]
    for g in COUNTY_NUTS3:
        q.append(("geo", g))
    for y in YEARS:
        q.append(("time", str(y)))
    r = requests.get(base, params=q, timeout=300)
    r.raise_for_status()
    data = r.json()
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    (RAW_DIR / "tour_occ_nin3_2022_2025.json").write_text(json.dumps(data), encoding="utf-8")
    print(f"  Saved raw: {len(data.get('value', {}))} values")

    # Download population
    print("Downloading demo_r_pjanaggr3 (population)...")
    base2 = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/demo_r_pjanaggr3"
    q2 = [("format", "JSON"), ("lang", "EN")]
    for g in COUNTY_NUTS3:
        q2.append(("geo", g))
    for y in YEARS:
        q2.append(("time", str(y)))
    # Filter: total population, all ages
    q2.append(("sex", "T"))
    q2.append(("age", "TOTAL"))
    r2 = requests.get(base2, params=q2, timeout=300)
    r2.raise_for_status()
    data2 = r2.json()
    (RAW_DIR / "demo_r_pjanaggr3_2022_2025.json").write_text(json.dumps(data2), encoding="utf-8")
    print(f"  Saved raw: {len(data2.get('value', {}))} values")
    print("Done.")
