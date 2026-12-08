import csv
import json
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

RAW = Path("data/raw/gbif")
OUT = Path("data/processed/gbif")
OUT.mkdir(parents=True, exist_ok=True)
GEO = json.loads(Path("data/boundaries/romania-nuts2.geojson").read_text())
NUTS2 = ["RO11", "RO12", "RO21", "RO22", "RO31", "RO32", "RO41", "RO42"]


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


def assign_nuts2(lat, lon):
    for feature in GEO["features"]:
        if point_in_geom(lon, lat, feature["geometry"]):
            code = feature["properties"]["NUTS_ID"]
            return code if code in NUTS2 else None
    return None


def find_csv(zpath):
    with zipfile.ZipFile(zpath) as z:
        names = [n for n in z.namelist() if n.lower().endswith(".csv")]
        if not names:
            raise SystemExit(f"No CSV in {zpath}")
        name = names[0]
        with z.open(name) as fh:
            text = fh.read().decode("utf-8", errors="replace")
    return text


def parse_float(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def main():
    zips = sorted(RAW.glob("*.zip"))
    if not zips:
        raise SystemExit("No GBIF download zip found. Run download_gbif_birds.py first.")
    text = find_csv(zips[-1])
    rows = list(csv.DictReader(text.splitlines(), delimiter="\t"))
    if not rows:
        raise SystemExit("Downloaded occurrence CSV is empty")

    seen = set()
    observations = []
    unassigned = []
    reasons = Counter()
    for row in rows:
        gbif_id = row.get("gbifID") or row.get("id") or ""
        lat = parse_float(row.get("decimalLatitude"))
        lon = parse_float(row.get("decimalLongitude"))
        year = row.get("year")
        month = row.get("month")
        date = row.get("eventDate") or row.get("date")
        name = row.get("scientificName") or ""
        status = "ok"
        if not gbif_id or gbif_id in seen:
            status = "duplicate_gbif_id"
            reasons[status] += 1
        else:
            seen.add(gbif_id)
        if lat is None or lon is None:
            status = "missing_coordinates"
            reasons[status] += 1
        elif not (-90 <= lat <= 90 and -180 <= lon <= 180):
            status = "invalid_coordinates"
            reasons[status] += 1
        elif row.get("countryCode") and row.get("countryCode") != "RO":
            status = "outside_romania"
            reasons[status] += 1
        else:
            code = assign_nuts2(lat, lon)
            if not code:
                status = "unassigned_nuts2"
                reasons[status] += 1
                unassigned.append({"gbif_id": gbif_id, "latitude": lat, "longitude": lon, "reason": status})
            else:
                region = code
        if status != "ok":
            region = locals().get("region")
        obs = {
            "gbif_id": gbif_id,
            "species": row.get("species") or "",
            "scientific_name": name,
            "observation_date": date or "",
            "year": year or "",
            "month": month or "",
            "latitude": lat,
            "longitude": lon,
            "region_code": region if status == "ok" else "",
            "basis_of_record": row.get("basisOfRecord") or "",
            "dataset_key": row.get("datasetKey") or "",
            "license": row.get("license") or "",
            "coordinate_uncertainty": parse_float(row.get("coordinateUncertaintyInMeters")),
            "data_status": status,
        }
        observations.append(obs)

    obs_path = OUT / "bird_observations.csv"
    with obs_path.open("w", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(observations[0].keys()))
        writer.writeheader()
        writer.writerows(observations)

    with (OUT / "nuts2_assignment_quality.csv").open("w", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=["gbif_id", "latitude", "longitude", "reason"])
        writer.writeheader()
        writer.writerows(unassigned)

    valid = [r for r in observations if r["data_status"] == "ok"]
    richness = defaultdict(lambda: {"species": set(), "records": 0, "datasets": set()})
    for r in valid:
        key = (r["region_code"], r["year"])
        richness[key]["species"].add(r["scientific_name"])
        richness[key]["records"] += 1
        richness[key]["datasets"].add(r["dataset_key"])
    with (OUT / "bird_richness_annual.csv").open("w", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(["region_code", "year", "unique_species", "occurrence_records", "unique_datasets"])
        for (region, year), d in sorted(richness.items()):
            writer.writerow([region, year, len(d["species"]), d["records"], len(d["datasets"])])

    season = defaultdict(lambda: {"species": set(), "records": 0})
    for r in valid:
        key = (r["region_code"], r["year"], r["month"])
        season[key]["species"].add(r["scientific_name"])
        season[key]["records"] += 1
    with (OUT / "bird_seasonality_monthly.csv").open("w", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(["region_code", "year", "month", "unique_species", "occurrence_records"])
        for (region, year, month), d in sorted(season.items(), key=lambda kv: (kv[0][0], kv[0][1], int(kv[0][2] or 0))):
            writer.writerow([region, year, month, len(d["species"]), d["records"]])

    species = Counter((r["region_code"], r["year"], r["scientific_name"]) for r in valid)
    with (OUT / "bird_species_regional.csv").open("w", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(["region_code", "year", "species", "occurrence_records"])
        for (region, year, name), count in sorted(species.items()):
            writer.writerow([region, year, name, count])

    species_month = Counter((r["region_code"], r["year"], r["month"], r["scientific_name"]) for r in valid)
    with (OUT / "bird_species_monthly.csv").open("w", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(["region_code", "year", "month", "species", "occurrence_records"])
        for (region, year, month, name), count in sorted(species_month.items(), key=lambda kv: (kv[0][0], kv[0][1], int(kv[0][2] or 0), kv[0][3])):
            writer.writerow([region, year, month, name, count])

    datasets = defaultdict(set)
    for r in valid:
        datasets[(r["region_code"], r["year"])].add(r["dataset_key"])
    with (OUT / "bird_datasets_annual.csv").open("w", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(["region_code", "year", "unique_datasets"])
        for (region, year), values in sorted(datasets.items()):
            writer.writerow([region, year, len(values)])

    by_region = Counter(r["region_code"] for r in valid)
    by_year = Counter(r["year"] for r in valid)
    by_month = Counter(r["month"] for r in valid)
    basis = Counter(r["basis_of_record"] for r in observations)
    validation = {
        "downloaded_records": len(rows),
        "processed_records": len(observations),
        "valid_assigned_records": len(valid),
        "assigned_to_nuts2": len(valid),
        "excluded_or_flagged": dict(reasons),
        "assignment_rate": round(len(valid) / len(observations), 4) if observations else 0,
        "by_region": dict(by_region),
        "by_year": dict(by_year),
        "by_month": dict(by_month),
        "basis_of_record": dict(basis),
        "duplicate_gbif_ids": reasons.get("duplicate_gbif_id", 0),
        "missing_coordinates": reasons.get("missing_coordinates", 0),
        "invalid_coordinates": reasons.get("invalid_coordinates", 0),
        "outside_romania": reasons.get("outside_romania", 0),
        "unassigned_nuts2": reasons.get("unassigned_nuts2", 0),
        "filtering_decisions": "No records silently discarded. Unassigned and invalid records remain in bird_observations.csv with data_status and in nuts2_assignment_quality.csv. Analytical datasets use only valid assigned records.",
        "scientific_limitations": "Occurrence counts are recording effort, not abundance or population. Richness is observed richness, not complete species richness.",
    }
    (OUT / "validation.json").write_text(json.dumps(validation, indent=2))
    print(json.dumps(validation, indent=2))


if __name__ == "__main__":
    main()