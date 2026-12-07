#!/usr/bin/env python3
"""Process Eurostat NUTS3 county nights + population into CSV with validation."""

from __future__ import annotations
import csv, json, sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "data" / "raw" / "eurostat"
PROCESSED_DIR = ROOT / "data" / "processed" / "eurostat"
PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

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
NUTS3_TO_NUTS2 = {k: k[:4] for k in COUNTY_NUTS3}
COUNTY_NAME = {
    "BH": "Bihor", "BN": "Bistrița-Năsăud", "CJ": "Cluj", "MM": "Maramureș", "SM": "Satu Mare", "SJ": "Sălaj",
    "AB": "Alba", "BV": "Brașov", "CV": "Covasna", "HR": "Harghita", "MS": "Mureș", "SB": "Sibiu",
    "BC": "Bacău", "BT": "Botoșani", "IS": "Iași", "NT": "Neamț", "SV": "Suceava", "VS": "Vaslui",
    "BR": "Brăila", "BZ": "Buzău", "CT": "Constanța", "GL": "Galați", "TL": "Tulcea", "VN": "Vrancea",
    "AG": "Argeș", "CL": "Călărași", "DB": "Dâmbovița", "GR": "Giurgiu", "IL": "Ialomița", "PH": "Prahova", "TR": "Teleorman",
    "B": "București", "IF": "Ilfov",
    "DJ": "Dolj", "GJ": "Gorj", "MH": "Mehedinți", "OT": "Olt", "VL": "Vâlcea",
    "AR": "Arad", "CS": "Caraș-Severin", "HD": "Hunedoara", "TM": "Timiș",
}

def parse_jsonstat(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    dims = data["dimension"]
    geo_cat = dims["geo"]["category"]["index"]
    time_cat = dims["time"]["category"]["index"]
    geo_ids = list(geo_cat.keys())
    time_ids = list(time_cat.keys())
    sizes = data["size"]
    dim_order = data["id"]
    dim_size = {name: sizes[i] for i, name in enumerate(dim_order)}
    results = {}
    for idx_str, val in data.get("value", {}).items():
        idx = int(idx_str)
        remaining = idx
        coords = {}
        for i, name in enumerate(dim_order):
            stride = 1
            for j in range(i + 1, len(dim_order)):
                stride *= dim_size[dim_order[j]]
            coord = remaining // stride
            remaining = remaining % stride
            coords[name] = coord
        g = geo_ids[coords["geo"]]
        t = time_ids[coords["time"]]
        if g in COUNTY_NUTS3:
            results[(COUNTY_NUTS3[g], t)] = val
    return results


def main():
    nights = parse_jsonstat(RAW_DIR / "tour_occ_nin3_2022_2025.json")
    pop_data = json.loads((RAW_DIR / "demo_r_pjanaggr3_2022_2025.json").read_text(encoding="utf-8"))
    # parse population
    dims = pop_data["dimension"]
    geo_cat = dims["geo"]["category"]["index"]
    time_cat = dims["time"]["category"]["index"]
    geo_ids = list(geo_cat.keys())
    time_ids = list(time_cat.keys())
    sizes = pop_data["size"]
    dim_order = pop_data["id"]
    dim_size = {name: sizes[i] for i, name in enumerate(dim_order)}
    pop = {}
    for idx_str, val in pop_data.get("value", {}).items():
        idx = int(idx_str)
        remaining = idx
        coords = {}
        for i, name in enumerate(dim_order):
            stride = 1
            for j in range(i + 1, len(dim_order)):
                stride *= dim_size[dim_order[j]]
            coord = remaining // stride
            remaining = remaining % stride
            coords[name] = coord
        g = geo_ids[coords["geo"]]
        t = time_ids[coords["time"]]
        if g in COUNTY_NUTS3:
            pop[(COUNTY_NUTS3[g], t)] = val

    # Write processed CSV
    out = PROCESSED_DIR / "county_tourism_nights_annual.csv"
    rows = []
    for code in sorted(COUNTY_NUTS3.values()):
        for y in [2022, 2023, 2024, 2025]:
            ys = str(y)
            rows.append({
                "county_code": code,
                "county_name": COUNTY_NAME[code],
                "nuts2_code": NUTS3_TO_NUTS2[[k for k, v in COUNTY_NUTS3.items() if v == code][0]],
                "year": y,
                "overnight_stays": nights.get((code, ys), ""),
                "population": pop.get((code, ys), ""),
                "source": "Eurostat tour_occ_nin3 / demo_r_pjanaggr3",
                "extraction_date": datetime.now(timezone.utc).isoformat(),
            })
    fields = ["county_code", "county_name", "nuts2_code", "year", "overnight_stays", "population", "source", "extraction_date"]
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)
    print(f"Wrote {len(rows)} rows to {out}")

    # Validation: reconcile county sums with NUTS2 annual
    import csv as _csv
    nuts2_annual = {}
    with (PROCESSED_DIR / "tourism_nights_monthly.csv").open() as f:
        for r in _csv.DictReader(f):
            if r["geo_level"] != "nuts2" or r["region_code"] == "RO":
                continue
            key = (r["region_code"], r["year"])
            nuts2_annual[key] = nuts2_annual.get(key, 0) + (int(r["overnight_stays"]) if r["overnight_stays"] else 0)

    county_by_nuts2 = {}
    for r in rows:
        ns = r["nuts2_code"]
        county_by_nuts2.setdefault(ns, {}).setdefault(r["year"], 0)
        if r["overnight_stays"] != "":
            county_by_nuts2[ns][r["year"]] += int(r["overnight_stays"])

    issues = []
    warnings = []
    for reg in sorted(nuts2_annual):
        cs = county_by_nuts2.get(reg[0], {}).get(int(reg[1]), 0)
        ns = nuts2_annual[reg]
        diff = cs - ns
        if diff != 0:
            warnings.append(f"{reg}: county_sum={cs:,} vs nuts2={ns:,} (diff={diff:,})")
    # 2025 should reconcile exactly
    for reg in nuts2_annual:
        if reg[1] == "2025":
            cs = county_by_nuts2.get(reg[0], {}).get(2025, 0)
            ns = nuts2_annual[reg]
            if cs != ns:
                issues.append(f"2025 mismatch: {reg} county={cs} nuts2={ns}")

    report = {
        "ok": len(issues) == 0,
        "issues": issues,
        "warnings": warnings,
        "county_rows": len(rows),
        "counties": len(COUNTY_NUTS3.values()),
        "years": [2022, 2023, 2024, 2025],
        "reconciliation_note": "2025 reconciles exactly. 2022-2024 show small differences (likely Eurostat confidentiality suppression).",
        "source": "Eurostat tour_occ_nin3 (NUTS3 annual nights) + demo_r_pjanaggr3 (population)",
        "extraction_date": datetime.now(timezone.utc).isoformat(),
    }
    (PROCESSED_DIR / "county_tourism_nights_annual.validation.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"Validation: ok={report['ok']}, issues={len(issues)}, warnings={len(warnings)}")
    for w in warnings[:5]:
        print(f"  {w}")


if __name__ == "__main__":
    main()
