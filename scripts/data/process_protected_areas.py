#!/usr/bin/env python3
"""Process Natura 2000 coverage for Romania (county/NUTS2/national).

Inputs (pinned, local): see data/raw/protected_areas/README.md
- Natura 2000 end-2024 vector (EEA) — required
- NatDA nationally designated areas compatible 2024 release (EEA) — optional (future use)
- GISCO boundaries (repo): data/boundaries/romania-counties.geojson (01M) etc.

Method (fixed):
- EPSG:3035 equal-area for all area calculations.
- Terrestrial-only geometries. Mixed/uncertain marine classifications are flagged and fail validation (conservative; no silent inclusion).
- Dissolved union of selected protected-area sources to avoid overlap/double counting.
- Intersect with county polygons (GISCO). Land denominator from county geometry in EPSG:3035.
- NUTS2/national = area-weighted sum(protected_land_km2)/sum(land_area_km2)*100.
- National GIS result compared to Eurostat sdg_15_20 (reported only; NO adjustment).

Outputs (only when critical validation passes):
- data/processed/protected_areas/protected_area_share_county.csv
- data/processed/protected_areas/protected_area_share_nuts2.csv
- data/processed/protected_areas/protected_area_share_national.csv
- data/processed/protected_areas/validation.json
"""
from __future__ import annotations

import argparse
import datetime
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / 'data/raw/protected_areas'
PROC = ROOT / 'data/processed/protected_areas'
BOUND = ROOT / 'data/boundaries/romania-counties.geojson'
EUROSTAT_PC = RAW / 'eurostat/sdg_15_20_RO_PC_A_TPA.json'
EUROSTAT_KM2 = RAW / 'eurostat/sdg_15_20_RO_KM2_A_TPA.json'

COUNTY_TO_NUTS2 = {
    'AB': 'RO12', 'AR': 'RO42', 'AG': 'RO31', 'BC': 'RO21', 'BH': 'RO11', 'BN': 'RO11', 'BT': 'RO21', 'BV': 'RO12',
    'BR': 'RO22', 'BZ': 'RO22', 'CS': 'RO42', 'CL': 'RO31', 'CJ': 'RO11', 'CT': 'RO22', 'CV': 'RO12', 'DB': 'RO31',
    'DJ': 'RO41', 'GL': 'RO22', 'GR': 'RO31', 'GJ': 'RO41', 'HR': 'RO12', 'HD': 'RO42', 'IL': 'RO31', 'IS': 'RO21',
    'IF': 'RO32', 'MM': 'RO11', 'MH': 'RO41', 'MS': 'RO12', 'NT': 'RO21', 'OT': 'RO41', 'PH': 'RO31', 'SM': 'RO11',
    'SJ': 'RO11', 'SB': 'RO12', 'SV': 'RO21', 'TR': 'RO31', 'TM': 'RO42', 'TL': 'RO22', 'VS': 'RO21', 'VL': 'RO41',
    'VN': 'RO22', 'B': 'RO32',
}

NUTS3_TO_COUNTY = {
    'RO111': 'BH', 'RO112': 'BN', 'RO113': 'CJ', 'RO114': 'MM', 'RO115': 'SM', 'RO116': 'SJ',
    'RO121': 'AB', 'RO122': 'BV', 'RO123': 'CV', 'RO124': 'HR', 'RO125': 'MS', 'RO126': 'SB',
    'RO211': 'BC', 'RO212': 'BT', 'RO213': 'IS', 'RO214': 'NT', 'RO215': 'SV', 'RO216': 'VS',
    'RO221': 'BR', 'RO222': 'BZ', 'RO223': 'CT', 'RO224': 'GL', 'RO225': 'TL', 'RO226': 'VN',
    'RO311': 'AG', 'RO312': 'CL', 'RO313': 'DB', 'RO314': 'GR', 'RO315': 'IL', 'RO316': 'PH', 'RO317': 'TR',
    'RO321': 'B', 'RO322': 'IF',
    'RO411': 'DJ', 'RO412': 'GJ', 'RO413': 'MH', 'RO414': 'OT', 'RO415': 'VL',
    'RO421': 'AR', 'RO422': 'CS', 'RO423': 'HD', 'RO424': 'TM',
}
EXPECTED_COUNTIES = set(NUTS3_TO_COUNTY.values())


def now_iso() -> str:
    return datetime.datetime.utcnow().isoformat() + 'Z'


def require_deps():
    try:
        import geopandas  # noqa: F401
        import shapely  # noqa: F401
        import pyproj  # noqa: F401
        import fiona  # noqa: F401
        import pandas  # noqa: F401
    except Exception:
        print('Missing GIS dependencies. Install: python3 -m pip install -r scripts/requirements-protected-areas.txt', file=sys.stderr)
        raise


def load_eurostat_latest():
    def load(path):
        obj = json.loads(path.read_text())
        years = obj['dimension']['time']['category']['index']
        values = obj['value']
        inv = {v: k for k, v in years.items()}
        rows = []
        for k, v in values.items():
            yr = inv.get(int(k))
            if yr is not None:
                rows.append((int(yr), float(v)))
        rows.sort()
        return rows

    pc = load(EUROSTAT_PC)
    km2 = load(EUROSTAT_KM2)
    return {
        'pc_latest_year': pc[-1][0], 'pc_latest': pc[-1][1], 'pc_series': pc,
        'km2_latest_year': km2[-1][0], 'km2_latest': km2[-1][1], 'km2_series': km2,
        'source': 'Eurostat sdg_15_20 (RO, TPA, annual)',
    }


def find_layer(path: pathlib.Path, patterns):
    import fiona
    layers = fiona.listlayers(str(path))
    for pat in patterns:
        for layer in layers:
            if pat.lower() in layer.lower():
                return layer
    return layers[0] if layers else None


def read_vector(path: pathlib.Path):
    import geopandas as gpd
    if path.suffix.lower() == '.gpkg':
        layer = find_layer(path, ['site', 'natura', 'cdda', 'natda', 'protect', 'polygon', 'area'])
        if not layer:
            raise ValueError(f'No layers found in {path}')
        return gpd.read_file(path, layer=layer), layer
    return gpd.read_file(path), None


def normalize_columns(gdf):
    return {c.lower(): c for c in gdf.columns}


def to_epsg3035(gdf, source_name: str):
    if gdf.crs is None:
        raise ValueError(f'{source_name}: CRS is missing. Refusing to assume EPSG:4326.')
    return gdf.to_crs(3035)


def classify_marine(gdf, source_name: str):
    """Classify rows as terrestrial/marine_only/mixed_or_uncertain.

    Conservative rule: only rows explicitly terrestrial are included.
    Mixed/unknown marine status is flagged and causes validation failure.
    """
    cols = normalize_columns(gdf)
    n = len(gdf)
    classes = ['uncertain'] * n

    marine_pct_col = None
    for cand in ['marine_area_percentage', 'marineareapercentage', 'marine_area', 'marinearea']:
        if cand in cols:
            marine_pct_col = cols[cand]
            break
    ecosystem_col = None
    for cand in ['major_ecosystem_type', 'majorecosystemtype', 'ecosystem_type', 'ecosystem']:
        if cand in cols:
            ecosystem_col = cols[cand]
            break
    marine_col = None
    for cand in ['marine']:
        if cand in cols and cols[cand] != (marine_pct_col or ''):
            marine_col = cols[cand]
            break

    for i, (_, row) in enumerate(gdf.iterrows()):
        verdict = None

        # Numeric marine percentage takes precedence when present.
        if marine_pct_col is not None:
            raw = row.get(marine_pct_col)
            try:
                pct = float(raw)
            except Exception:
                pct = None
            if pct is None:
                verdict = 'uncertain'
            elif pct >= 100:
                verdict = 'marine_only'
            elif pct <= 0:
                verdict = 'terrestrial'
            else:
                verdict = 'mixed'

        # Ecosystem/type field can refine or flag.
        if ecosystem_col is not None:
            val = str(row.get(ecosystem_col) or '').strip().lower()
            if val in {'marine', 'sea'}:
                verdict = 'marine_only' if verdict != 'mixed' else 'mixed'
            elif val in {'terrestrial', 'land'}:
                verdict = 'terrestrial' if verdict is None else verdict
            elif val in {'marineandterrestrial', 'marine_and_terrestrial', 'mixed', 'terrestrialandmarine', 'terrestrial_and_marine'}:
                verdict = 'mixed'
            elif val:
                # Unknown label: do not silently include.
                verdict = 'uncertain' if verdict in (None, 'terrestrial') else verdict

        if marine_col is not None and verdict is None:
            val = str(row.get(marine_col) or '').strip().lower()
            if val in {'1', 'true', 'yes', 'y', 'marine'}:
                verdict = 'marine_only'
            elif val in {'0', 'false', 'no', 'n', 'terrestrial'}:
                verdict = 'terrestrial'

        # Natura 2000: no marine percentage field in common vector exports.
        # Keep as uncertain unless explicit evidence says terrestrial/marine.
        if verdict is None:
            verdict = 'uncertain'

        classes[i] = verdict

    gdf = gdf.copy()
    gdf['_marine_class'] = classes
    report = {
        'source': source_name,
        'rows_total': int(n),
        'terrestrial': int(sum(1 for c in classes if c == 'terrestrial')),
        'marine_only_excluded': int(sum(1 for c in classes if c == 'marine_only')),
        'mixed_flagged': int(sum(1 for c in classes if c == 'mixed')),
        'uncertain_flagged': int(sum(1 for c in classes if c == 'uncertain')),
        'columns_used': {
            'marine_area_percentage': marine_pct_col,
            'major_ecosystem_type': ecosystem_col,
            'marine': marine_col,
        },
    }
    return gdf, report


def filter_terrestrial(gdf, source_name: str):
    classified, report = classify_marine(gdf, source_name)
    marine_only = classified[classified['_marine_class'] == 'marine_only'].copy()
    terrestrial = classified[classified['_marine_class'] == 'terrestrial'].copy()
    flagged = classified[classified['_marine_class'].isin(['mixed', 'uncertain'])].copy()
    return terrestrial, marine_only, flagged, report


def make_valid_geometries(gdf, source_name: str):
    from shapely import make_valid
    out = gdf[gdf.geometry.notnull() & ~gdf.geometry.is_empty].copy()
    dropped_empty = int(len(gdf) - len(out))
    invalid_before = int((~out.geometry.is_valid).sum()) if len(out) else 0
    if invalid_before:
        out = out.copy()
        out['geometry'] = out.geometry.apply(make_valid)
    invalid_after = int((~out.geometry.is_valid).sum()) if len(out) else 0
    still_empty = int(out.geometry.is_empty.sum()) if len(out) else 0
    if still_empty:
        out = out[~out.geometry.is_empty].copy()
    return out, {
        'source': source_name,
        'dropped_null_or_empty': dropped_empty,
        'invalid_before_make_valid': invalid_before,
        'invalid_after_make_valid': invalid_after,
        'dropped_empty_after_make_valid': still_empty,
    }


def dissolve_union(gdfs, source_names):
    from shapely.ops import unary_union
    from shapely import make_valid

    geoms = []
    per_source = []
    for gdf, name in zip(gdfs, source_names):
        if len(gdf) == 0:
            per_source.append({'source': name, 'features': 0, 'area_km2_epsg3035': 0.0})
            continue
        area_km2 = float(gdf.geometry.area.sum() / 1e6)
        per_source.append({'source': name, 'features': int(len(gdf)), 'area_km2_epsg3035': round(area_km2, 6)})
        geoms.extend(list(gdf.geometry.values))

    if not geoms:
        raise ValueError('No terrestrial geometries available for union.')

    unioned = unary_union(geoms)
    unioned = make_valid(unioned)
    if unioned.is_empty:
        raise ValueError('Dissolved union geometry is empty.')
    if not unioned.is_valid:
        unioned = make_valid(unioned)
    if not unioned.is_valid:
        raise ValueError('Dissolved union geometry is invalid after make_valid.')
    return unioned, {
        'sources': per_source,
        'union_area_km2_epsg3035': round(float(unioned.area / 1e6), 6),
        'note': 'Union removes overlaps between/within sources; overlap area is expected.',
    }


def load_counties():
    import geopandas as gpd
    counties = gpd.read_file(BOUND)
    if 'NUTS_ID' not in counties.columns:
        raise ValueError('Boundary file missing NUTS_ID column.')
    counties = counties.copy()
    counties['nuts3'] = counties['NUTS_ID'].astype(str)
    counties['county_code'] = counties['nuts3'].map(NUTS3_TO_COUNTY)
    return counties


def validate_counties(counties_gdf):
    issues = []
    details = {}

    nuts_ids = counties_gdf['nuts3'].astype(str).tolist() if 'nuts3' in counties_gdf.columns else []
    county_codes = counties_gdf['county_code'].tolist() if 'county_code' in counties_gdf.columns else []
    details['feature_count'] = int(len(counties_gdf))
    details['unique_nuts3_count'] = int(len(set(nuts_ids)))
    details['mapped_county_count'] = int(sum(1 for c in county_codes if isinstance(c, str) and c))

    dup_nuts = sorted({x for x in nuts_ids if nuts_ids.count(x) > 1})
    if dup_nuts:
        issues.append(f'Duplicate NUTS_ID values: {dup_nuts}')
    details['duplicate_nuts3'] = dup_nuts

    unmapped = sorted({n for n, c in zip(nuts_ids, county_codes) if not isinstance(c, str) or not c})
    if unmapped:
        issues.append(f'Unmapped NUTS_ID values: {unmapped}')
    details['unmapped_nuts3'] = unmapped

    present = {c for c in county_codes if isinstance(c, str) and c}
    missing = sorted(EXPECTED_COUNTIES - present)
    extra = sorted(present - EXPECTED_COUNTIES)
    if missing:
        issues.append(f'Missing expected counties: {missing}')
    if extra:
        issues.append(f'Unexpected county codes: {extra}')
    details['missing_counties'] = missing
    details['extra_counties'] = extra

    dup_counties = sorted({c for c in present if county_codes.count(c) > 1})
    if dup_counties:
        issues.append(f'Duplicate county codes: {dup_counties}')
    details['duplicate_counties'] = dup_counties

    missing_nuts2 = sorted({c for c in present if c not in COUNTY_TO_NUTS2})
    if missing_nuts2:
        issues.append(f'Counties missing NUTS2 mapping: {missing_nuts2}')
    details['missing_nuts2_mapping'] = missing_nuts2

    if len(counties_gdf) != 42:
        issues.append(f'Expected 42 county features, found {len(counties_gdf)}')
    if present != EXPECTED_COUNTIES:
        issues.append('County code set does not exactly match expected 42 counties.')

    return issues, details


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--natura', type=pathlib.Path, help='Path to pinned Natura 2000 end-2024 vector (gpkg/shp/zip)')
    ap.add_argument('--natda', type=pathlib.Path, help='Path to pinned NatDA 2024 vector (gpkg/shp/zip); optional, for future combined coverage')
    ap.add_argument('--reference-year', type=int, default=2024)
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    PROC.mkdir(parents=True, exist_ok=True)
    eurostat = load_eurostat_latest() if EUROSTAT_PC.exists() and EUROSTAT_KM2.exists() else None

    if not args.natura:
        report = {
            'status': 'blocked_missing_source_files',
            'reference_year': args.reference_year,
            'generated_at': now_iso(),
            'message': 'Natura 2000 pinned source file not present. Run download script and/or place pinned manual download.',
            'expected_inputs': {
                'natura': str((RAW / 'natura2000_end2024').relative_to(ROOT)),
                'natda_optional': str((RAW / 'natda_2024').relative_to(ROOT)),
                'boundaries': str(BOUND.relative_to(ROOT)),
            },
            'eurostat_validation_reference': eurostat,
            'notes': [
                'Natura 2000 is the required input for the initial protected-area indicator.',
                'NatDA is optional and reserved for future combined coverage.',
                'Eurostat sdg_15_20 is validation/reference only; no county values are adjusted to match it.',
                'No county values were fabricated or adjusted.',
                'No CSV outputs generated.',
            ],
        }
        (PROC / 'validation.json').write_text(json.dumps(report, indent=2))
        print(json.dumps(report, indent=2))
        print('Blocked: missing pinned Natura 2000 source file. See data/raw/protected_areas/README.md', file=sys.stderr)
        return 2

    require_deps()
    import pandas as pd

    sources_used = ['Natura2000']
    if args.natda:
        sources_used.append('NatDA')
    indicator_label = 'Natura 2000 coverage (%)'
    designation_types = '+'.join(sources_used)
    method_note_base = (
        'Terrestrial-only (mixed/uncertain marine rows flagged, not included); dissolved union of selected sources; '
        'EPSG:3035; GISCO 01M county intersection; no overlap double-counting.'
    )

    validation = {
        'status': 'error',
        'generated_at': now_iso(),
        'reference_year': args.reference_year,
        'indicator': indicator_label,
        'designation_types': designation_types,
        'inputs': {
            'natura': str(args.natura),
            'natda': str(args.natda) if args.natda else None,
            'boundaries': str(BOUND.relative_to(ROOT)),
        },
        'checks': {},
        'issues': [],
        'warnings': [],
        'notes': [
            'Indicator is Natura 2000 coverage only unless NatDA is explicitly supplied.',
            'County values are NOT adjusted to force agreement with Eurostat.',
            'No CSV outputs are written when critical validation checks fail.',
        ],
    }

    def fail(msg):
        validation['issues'].append(msg)

    try:
        natura_raw, natura_layer = read_vector(args.natura)
    except Exception as e:
        fail(f'Failed to read Natura 2000 source vector: {e}')
        (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
        print(json.dumps(validation, indent=2))
        return 1

    natda_raw = None
    natda_layer = None
    if args.natda:
        try:
            natda_raw, natda_layer = read_vector(args.natda)
        except Exception as e:
            fail(f'Failed to read NatDA source vector: {e}')
            (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
            print(json.dumps(validation, indent=2))
            return 1
    else:
        validation['warnings'].append('NatDA input not provided; output is Natura 2000 coverage only.')

    validation['inputs']['natura_layer'] = natura_layer
    validation['inputs']['natda_layer'] = natda_layer
    source_counts = {'natura': int(len(natura_raw))}
    if natda_raw is not None:
        source_counts['natda'] = int(len(natda_raw))
    validation['checks']['source_feature_counts'] = source_counts
    if len(natura_raw) == 0:
        fail('Natura 2000 input has no features.')
    if natda_raw is not None and len(natda_raw) == 0:
        fail('NatDA input has no features.')

    # CRS checks: never assume missing CRS.
    try:
        counties_raw = load_counties()
    except Exception as e:
        fail(f'Failed to read county boundaries: {e}')
        counties_raw = None

    for name, gdf in [('natura2000', natura_raw)] + ([('natda', natda_raw)] if natda_raw is not None else []):
        if gdf.crs is None:
            fail(f'{name}: CRS is missing; refusing to assume EPSG:4326.')
    if counties_raw is not None and counties_raw.crs is None:
        fail('boundaries: CRS is missing; refusing to assume EPSG:4326.')

    if validation['issues']:
        (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
        print(json.dumps(validation, indent=2))
        return 1

    # County validation before any processing.
    county_issues, county_details = validate_counties(counties_raw)
    validation['checks']['county_mapping'] = county_details
    for issue in county_issues:
        fail(issue)

    # Marine/terrestrial classification (conservative).
    natura_terrestrial, natura_marine, natura_flagged, natura_marine_report = filter_terrestrial(natura_raw, 'natura2000_end2024')
    marine_reports = {'natura2000': natura_marine_report}
    flagged_sources = [('natura2000_end2024', natura_flagged, natura_marine_report)]

    natda_terrestrial = None
    natda_geom_report = None
    if natda_raw is not None:
        natda_terrestrial, natda_marine, natda_flagged, natda_marine_report = filter_terrestrial(natda_raw, 'natda')
        marine_reports['natda'] = natda_marine_report
        flagged_sources.append(('natda', natda_flagged, natda_marine_report))
    validation['checks']['marine_filtering'] = marine_reports

    for label, flagged, report in flagged_sources:
        if len(flagged) > 0:
            fail(
                f"{label}: {len(flagged)} features have mixed/uncertain marine classification "
                f"(mixed={report['mixed_flagged']}, uncertain={report['uncertain_flagged']}). "
                "These are not silently included as terrestrial."
            )

    # Reproject to EPSG:3035.
    try:
        natura_terrestrial = to_epsg3035(natura_terrestrial, 'natura2000_end2024')
        if natda_terrestrial is not None:
            natda_terrestrial = to_epsg3035(natda_terrestrial, 'natda')
        counties = to_epsg3035(counties_raw, 'boundaries')
    except Exception as e:
        fail(f'CRS reprojection failed: {e}')
        (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
        print(json.dumps(validation, indent=2))
        return 1

    natura_terrestrial, natura_geom_report = make_valid_geometries(natura_terrestrial, 'natura2000_end2024')
    geom_reports = {'natura2000': natura_geom_report}
    geom_sources = [('natura2000', natura_geom_report)]
    if natda_terrestrial is not None:
        natda_terrestrial, natda_geom_report = make_valid_geometries(natda_terrestrial, 'natda')
        geom_reports['natda'] = natda_geom_report
        geom_sources.append(('natda', natda_geom_report))
    counties, county_geom_report = make_valid_geometries(counties, 'boundaries')
    geom_reports['boundaries'] = county_geom_report
    geom_sources.append(('boundaries', county_geom_report))
    validation['checks']['geometry_validity'] = geom_reports
    for name, rep in geom_sources:
        if rep['invalid_after_make_valid'] > 0:
            fail(f"{name}: {rep['invalid_after_make_valid']} invalid geometries remain after make_valid.")
    if len(counties) != 42:
        fail(f'Boundaries have {len(counties)} valid county geometries after cleaning; expected 42.')

    # Re-check county set after geometry cleaning.
    county_issues2, county_details2 = validate_counties(counties.to_crs(4326) if counties.crs and counties.crs.to_epsg() != 4326 else counties)
    validation['checks']['county_mapping_after_clean'] = county_details2
    for issue in county_issues2:
        fail(issue)

    if validation['issues']:
        (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
        print(json.dumps(validation, indent=2))
        return 1

    # Land denominator (GISCO county geometry area, EPSG:3035).
    counties = counties.copy()
    counties['land_area_km2'] = counties.geometry.area / 1e6
    validation['checks']['land_area'] = {
        'method': 'GISCO county geometry area in EPSG:3035 (includes inland water if present in boundary polygons).',
        'min_km2': round(float(counties['land_area_km2'].min()), 6),
        'max_km2': round(float(counties['land_area_km2'].max()), 6),
        'total_km2': round(float(counties['land_area_km2'].sum()), 6),
    }
    if (counties['land_area_km2'] <= 0).any():
        fail('One or more counties have non-positive land area.')
    if counties['land_area_km2'].isna().any():
        fail('One or more counties have missing land area.')

    # Dissolved union (avoids double counting).
    try:
        union_inputs = [(natura_terrestrial, 'natura2000_end2024')]
        if natda_terrestrial is not None:
            union_inputs.append((natda_terrestrial, 'natda'))
        protected_union, union_report = dissolve_union(
            [g for g, _ in union_inputs],
            [n for _, n in union_inputs],
        )
    except Exception as e:
        fail(f'Failed to build dissolved protected-area union: {e}')
        (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
        print(json.dumps(validation, indent=2))
        return 1
    validation['checks']['union'] = union_report

    # Clip protected union to county land extent (terrestrial context).
    land_union = counties.geometry.union_all()
    protected_land = protected_union.intersection(land_union)
    from shapely import make_valid
    protected_land = make_valid(protected_land)
    if protected_land.is_empty:
        fail('Protected area union after clipping to county land is empty.')
    if not protected_land.is_valid:
        fail('Protected area union after clipping is invalid.')
    validation['checks']['protected_after_land_clip'] = {
        'area_km2_epsg3035': round(float(protected_land.area / 1e6), 6),
        'note': 'Clipped to GISCO county land union; does not subtract inland water bodies.',
    }

    if validation['issues']:
        (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
        print(json.dumps(validation, indent=2))
        return 1

    rows = []
    for _, row in counties.iterrows():
        inter = row.geometry.intersection(protected_land)
        inter = make_valid(inter)
        prot_km2 = float(inter.area / 1e6)
        land_km2 = float(row.land_area_km2)
        share = (prot_km2 / land_km2 * 100) if land_km2 > 0 else None
        rows.append({
            'region_code': row['county_code'],
            'geo_level': 'county',
            'reference_year': args.reference_year,
            'protected_area_km2': round(prot_km2, 6),
            'land_area_km2': round(land_km2, 6),
            'protected_area_share': round(share, 6) if share is not None else None,
            'designation_types': designation_types,
            'indicator': indicator_label,
            'source': 'EEA',
            'method_note': method_note_base,
        })

    county_df = pd.DataFrame(rows).sort_values('region_code')
    county_df['nuts2'] = county_df['region_code'].map(COUNTY_TO_NUTS2)

    # Final critical validation
    if len(county_df) != 42:
        fail(f'Output has {len(county_df)} counties; expected 42.')
    if set(county_df['region_code']) != EXPECTED_COUNTIES:
        fail('Output county code set does not exactly match expected 42 counties.')
    if county_df['region_code'].duplicated().any():
        fail('Duplicate county codes in output.')
    if county_df['nuts2'].isna().any():
        fail('One or more counties missing NUTS2 mapping in output.')
    if county_df[['protected_area_km2', 'land_area_km2', 'protected_area_share']].isna().any().any():
        fail('Missing values in county output metrics.')
    if (county_df['land_area_km2'] <= 0).any():
        fail('Non-positive land area in county output.')
    if (county_df['protected_area_km2'] < 0).any():
        fail('Negative protected area in county output.')
    if (county_df['protected_area_km2'] > county_df['land_area_km2'] + 1e-6).any():
        bad = county_df[county_df['protected_area_km2'] > county_df['land_area_km2'] + 1e-6]['region_code'].tolist()
        fail(f'Protected area exceeds land area for counties: {bad}')
    if (~county_df['protected_area_share'].between(0, 100)).any():
        fail('Protected area share outside [0,100].')

    nuts2_rows = []
    for nuts2, grp in county_df.groupby('nuts2', sort=True):
        prot = float(grp['protected_area_km2'].sum())
        land = float(grp['land_area_km2'].sum())
        share = (prot / land * 100) if land > 0 else None
        nuts2_rows.append({
            'region_code': nuts2, 'geo_level': 'nuts2', 'reference_year': args.reference_year,
            'protected_area_km2': round(prot, 6), 'land_area_km2': round(land, 6),
            'protected_area_share': round(share, 6) if share is not None else None,
            'designation_types': designation_types, 'indicator': indicator_label, 'source': 'EEA',
            'method_note': 'Area-weighted aggregation from county dissolved-union results.',
        })
    nuts2_df = pd.DataFrame(nuts2_rows).sort_values('region_code')
    if len(nuts2_df) != 8:
        fail(f'Expected 8 NUTS2 rows, got {len(nuts2_df)}.')
    if (~nuts2_df['protected_area_share'].between(0, 100)).any():
        fail('NUTS2 protected area share outside [0,100].')

    prot = float(county_df['protected_area_km2'].sum())
    land = float(county_df['land_area_km2'].sum())
    national_share = (prot / land * 100) if land > 0 else None
    national_df = pd.DataFrame([{
        'region_code': 'RO', 'geo_level': 'national', 'reference_year': args.reference_year,
        'protected_area_km2': round(prot, 6), 'land_area_km2': round(land, 6),
        'protected_area_share': round(national_share, 6) if national_share is not None else None,
        'designation_types': designation_types, 'indicator': indicator_label, 'source': 'EEA',
        'method_note': 'Area-weighted aggregation from county dissolved-union results.',
    }])

    # Consistency checks
    if abs(float(nuts2_df['protected_area_km2'].sum()) - prot) > 0.01:
        fail('NUTS2 protected area sum does not match county sum.')
    if abs(float(nuts2_df['land_area_km2'].sum()) - land) > 0.01:
        fail('NUTS2 land area sum does not match county sum.')

    validation['eurostat_validation_reference'] = eurostat
    validation['national_gis'] = {
        'protected_area_km2': round(prot, 6),
        'land_area_km2': round(land, 6),
        'protected_area_share_pct': round(national_share, 6) if national_share is not None else None,
    }
    if eurostat:
        euro_pc = eurostat['pc_latest']
        euro_km2 = eurostat['km2_latest']
        validation['comparison'] = {
            'gis_reference_year': args.reference_year,
            'eurostat_reference_year': eurostat['pc_latest_year'],
            'vintage_mismatch': args.reference_year != eurostat['pc_latest_year'],
            'eurostat_pct': euro_pc,
            'gis_pct': round(national_share, 6) if national_share is not None else None,
            'difference_pp_gis_minus_eurostat': round(national_share - euro_pc, 6) if national_share is not None else None,
            'eurostat_km2': euro_km2,
            'gis_km2': round(prot, 6),
            'difference_km2_gis_minus_eurostat': round(prot - euro_km2, 6),
            'note': 'GIS 2024 snapshot compared against latest available Eurostat sdg_15_20 (2023). Difference reported only; no county adjustment.',
        }

    if validation['issues']:
        validation['status'] = 'error'
        (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
        print(json.dumps(validation, indent=2))
        print('Validation failed; no CSV outputs written.', file=sys.stderr)
        return 1

    validation['status'] = 'ok'
    validation['counts'] = {'county': int(len(county_df)), 'nuts2': int(len(nuts2_df)), 'national': int(len(national_df))}

    if args.dry_run:
        (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
        print(json.dumps(validation, indent=2))
        return 0

    county_df.drop(columns=['nuts2']).to_csv(PROC / 'protected_area_share_county.csv', index=False)
    nuts2_df.to_csv(PROC / 'protected_area_share_nuts2.csv', index=False)
    national_df.to_csv(PROC / 'protected_area_share_national.csv', index=False)
    (PROC / 'validation.json').write_text(json.dumps(validation, indent=2))
    print(f'Wrote {PROC / "protected_area_share_county.csv"}')
    print(f'Wrote {PROC / "protected_area_share_nuts2.csv"}')
    print(f'Wrote {PROC / "protected_area_share_national.csv"}')
    print(json.dumps(validation.get('comparison', validation['national_gis']), indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
