#!/usr/bin/env python3
"""Assign GBIF bird records to counties via spatial join (point-in-polygon).

Produces county-level species counts and observation counts per year,
with effort (record count) stored alongside. Validates county totals
reconcile with NUTS2 totals.
"""

from __future__ import annotations
import csv, json, sys, math
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GEO = json.loads((ROOT / "data/boundaries/romania-counties.geojson").read_text())
OUT = ROOT / "data/processed/gbif"
OUT.mkdir(parents=True, exist_ok=True)

# NUTS3 -> county code
NUTS3_TO_COUNTY = {
    "RO111": "BH", "RO112": "BN", "RO113": "CJ", "RO114": "MM", "RO115": "SM", "RO116": "SJ",
    "RO121": "AB", "RO122": "BV", "RO123": "CV", "RO124": "HR", "RO125": "MS", "RO126": "SB",
    "RO211": "BC", "RO212": "BT", "RO213": "IS", "RO214": "NT", "RO215": "SV", "RO216": "VS",
    "RO221": "BR", "RO222": "BZ", "RO223": "CT", "RO224": "GL", "RO225": "TL", "RO226": "VN",
    "RO311": "AG", "RO312": "CL", "RO313": "DB", "RO314": "GR", "RO315": "IL", "RO316": "PH", "RO317": "TR",
    "RO321": "B", "RO322": "IF",
    "RO411": "DJ", "RO412": "GJ", "RO413": "MH", "RO414": "OT", "RO415": "VL",
    "RO421": "AR", "RO422": "CS", "RO423": "HD", "RO424": "TM",
}
COUNTY_TO_NUTS2 = {
    "BH": "RO11", "BN": "RO11", "CJ": "RO11", "MM": "RO11", "SM": "RO11", "SJ": "RO11",
    "AB": "RO12", "BV": "RO12", "CV": "RO12", "HR": "RO12", "MS": "RO12", "SB": "RO12",
    "BC": "RO21", "BT": "RO21", "IS": "RO21", "NT": "RO21", "SV": "RO21", "VS": "RO21",
    "BR": "RO22", "BZ": "RO22", "CT": "RO22", "GL": "RO22", "TL": "RO22", "VN": "RO22",
    "AG": "RO31", "CL": "RO31", "DB": "RO31", "GR": "RO31", "IL": "RO31", "PH": "RO31", "TR": "RO31",
    "B": "RO32", "IF": "RO32",
    "DJ": "RO41", "GJ": "RO41", "MH": "RO41", "OT": "RO41", "VL": "RO41",
    "AR": "RO42", "CS": "RO42", "HD": "RO42", "TM": "RO42",
}


def point_in_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][:2]
        xj, yj = ring[j][:2]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-15) + xi):
            inside = not inside
        j = i
    return inside


def point_in_geom(x, y, geom):
    coords = geom["coordinates"]
    if geom["type"] == "Polygon":
        if not point_in_ring(x, y, coords[0]):
            return False
        return not any(point_in_ring(x, y, hole) for hole in coords[1:])
    if geom["type"] == "MultiPolygon":
        for poly in coords:
            if point_in_ring(x, y, poly[0]) and not any(point_in_ring(x, y, hole) for hole in poly[1:]):
                return True
    return False


# Group features by NUTS2
FEATURES_BY_REGION = {}
for f in GEO["features"]:
    region = f["properties"]["NUTS_ID"][:4]
    FEATURES_BY_REGION.setdefault(region, []).append(f)

def haversine(lat1, lon1, lat2, lon2):
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat/2)**2 + math.cos(math.radians(lat1))*math.cos(math.radians(lat2))*math.sin(dlon/2)**2
    return R * 2 * math.asin(math.sqrt(a))


def nearest_county(lat, lon):
    best = None
    bd = 1e9
    for f in GEO["features"]:
        polys = [f["geometry"]["coordinates"]] if f["geometry"]["type"] == "Polygon" else f["geometry"]["coordinates"]
        for poly in polys:
            for ring in poly:
                for pt in ring:
                    d = haversine(lat, lon, pt[1], pt[0])
                    if d < bd:
                        bd = d
                        best = f["properties"]["NUTS_ID"]
    return NUTS3_TO_COUNTY.get(best), bd


def assign_county(lat, lon, region_hint=None):
    candidates = GEO["features"]
    if region_hint and region_hint in FEATURES_BY_REGION:
        candidates = FEATURES_BY_REGION[region_hint]
    for f in candidates:
        if point_in_geom(lon, lat, f["geometry"]):
            return NUTS3_TO_COUNTY.get(f["properties"]["NUTS_ID"]), "direct"
    for f in GEO["features"]:
        if point_in_geom(lon, lat, f["geometry"]):
            return NUTS3_TO_COUNTY.get(f["properties"]["NUTS_ID"]), "direct"
    # Proximity rule
    county, dist = nearest_county(lat, lon)
    if county and dist < 1.0:
        return county, "assigned_by_proximity"
    return None, "unassigned"


def main():
    # Read GBIF observations
    obs_path = ROOT / "data/processed/gbif/bird_observations.csv"
    # Aggregate: county -> year -> {species set, count}
    county_species = defaultdict(lambda: defaultdict(set))
    county_count = defaultdict(lambda: defaultdict(int))
    nuts2_count = defaultdict(lambda: defaultdict(int))  # for reconciliation
    unassigned = 0
    total = 0
    with obs_path.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            total += 1
            try:
                lat = float(row["latitude"])
                lon = float(row["longitude"])
            except (ValueError, KeyError):
                unassigned += 1
                continue
            year = row["year"]
            species = row["scientific_name"]
            region = row["region_code"]
            county, status = assign_county(lat, lon, region)
            if county is None:
                unassigned += 1
                continue
            county_species[county][year].add(species)
            county_count[county][year] += 1
            nuts2_count[region][year] += 1

    # Write county-level aggregates
    out_path = OUT / "bird_species_county.csv"
    rows = []
    for county in sorted(county_count):
        nuts2 = COUNTY_TO_NUTS2[county]
        for year in sorted(county_count[county]):
            rows.append({
                "county_code": county,
                "nuts2_code": nuts2,
                "year": year,
                "species_count": len(county_species[county][year]),
                "observation_count": county_count[county][year],
                "source": "GBIF spatial join (point-in-polygon, county boundaries)",
                "extraction_date": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
            })
    fields = ["county_code", "nuts2_code", "year", "species_count", "observation_count", "source", "extraction_date"]
    with out_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)
    print(f"Wrote {len(rows)} rows to {out_path}")

    # Reconciliation: county sums vs NUTS2
    county_by_nuts2 = defaultdict(lambda: defaultdict(int))
    for county, years in county_count.items():
        nuts2 = COUNTY_TO_NUTS2[county]
        for y, c in years.items():
            county_by_nuts2[nuts2][y] += c

    # Load original NUTS2 counts from bird_species_regional or compute from obs
    nuts2_original = defaultdict(lambda: defaultdict(int))
    with obs_path.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            nuts2_original[row["region_code"]][row["year"]] += 1

    issues = []
    warnings = []
    for reg in sorted(nuts2_original):
        for y in nuts2_original[reg]:
            cs = county_by_nuts2.get(reg, {}).get(y, 0)
            ns = nuts2_original[reg][y]
            diff = ns - cs  # unassigned within that NUTS2
            if diff > 0:
                warnings.append(f"{reg} {y}: {diff} records not assigned to any county (unassigned or outside boundaries)")

    # Check total
    total_assigned = sum(sum(v.values()) for v in county_count.values())
    print(f"Total records: {total}, assigned to county: {total_assigned}, unassigned: {unassigned}")

    report = {
        "total_records": total,
        "assigned_to_county": total_assigned,
        "unassigned": unassigned,
        "assignment_rate": round(total_assigned / total * 100, 2) if total else 0,
        "county_rows": len(rows),
        "counties_with_data": len(county_count),
        "issues": issues,
        "warnings": warnings[:20],
        "source": "GBIF spatial join (point-in-polygon, GISCO county boundaries)",
        "note": "County totals may not fully reconcile with NUTS2 totals due to records falling outside county boundaries or in border areas.",
    }
    (OUT / "bird_species_county.validation.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"Validation: assigned={total_assigned}, unassigned={unassigned}, rate={report['assignment_rate']}%")


if __name__ == "__main__":
    main()
