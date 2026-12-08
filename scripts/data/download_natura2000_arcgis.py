#!/usr/bin/env python3
"""Fetch Romania Natura 2000 end-2024 geometries from EEA ArcGIS REST API.

Outputs GeoPackage to data/raw/protected_areas/natura2000_end2024/.
Handles pagination and verifies total count. Preserves source metadata.
"""
from __future__ import annotations
import datetime, hashlib, json, math, os, pathlib, sys, time, urllib.parse, urllib.request

ROOT = pathlib.Path('/Users/adam/tama5adam.github.io')
OUT_DIR = ROOT / 'data/raw/protected_areas/natura2000_end2024'
OUT_GPKG = OUT_DIR / 'natura2000_end2024_ro.gpkg'
OUT_LAYER = 'natura2000_end2024_ro'
META_PATH = OUT_DIR / 'metadata.json'

# Official EEA ArcGIS REST service candidates for Natura 2000 end-2024 dataset.
# The EEA Datahub record (DOI 10.2909/95e717d4-81dc-415d-a8f0-fecdf7e686b0) points to
# ArcGIS REST services hosted on bio.discomap.eea.europa.eu.
SERVICE_CANDIDATES = [
    # End-2024 dataset-specific service names (preferred; pinned vintage)
    'https://bio.discomap.eea.europa.eu/arcgis/rest/services/ProtectedSites/Natura2000_end2024_Dyna_WM/MapServer',
    'https://bio.discomap.eea.europa.eu/arcgis/rest/services/ProtectedSites/Natura2000_end2024_Dyna_WGS84/MapServer',
    'https://bio.discomap.eea.europa.eu/arcgis/rest/services/ProtectedSites/Natura2000_Dyna_WM/MapServer',
    'https://bio.discomap.eea.europa.eu/arcgis/rest/services/ProtectedSites/Natura2000_Dyna_WGS84/MapServer',
]
# Fallback: discover from services root
SERVICES_ROOT = 'https://bio.discomap.eea.europa.eu/arcgis/rest/services/ProtectedSites'

UA = {'User-Agent': 'ecointelligence-natura2000/1.0 (+local GIS processing)'}
TIMEOUT = 120
PAGE_SIZE = 1000  # typical ArcGIS maxRecordCount; will be adjusted from service metadata

def now_iso():
    return datetime.datetime.utcnow().replace(microsecond=0).isoformat() + 'Z'

def sha256(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024*1024), b''):
            h.update(chunk)
    return h.hexdigest()

def http_get_json(url: str, params: dict | None = None) -> dict:
    if params:
        url = url + ('&' if '?' in url else '?') + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        raw = r.read()
        ct = (r.headers.get('Content-Type') or '').lower()
        status = getattr(r, 'status', 200)
    # Detect EEA maintenance HTML page (returned as 200/503 HTML)
    head = raw[:400].lower()
    if b'temporary disruption to european environment agency' in head or b'<html' in head and b'arcgis' not in head[:50].lower():
        raise RuntimeError(f'EEA service disruption/maintenance page returned (status={status}, ct={ct}, bytes={len(raw)})')
    try:
        obj = json.loads(raw.decode('utf-8'))
    except Exception as e:
        snippet = raw[:200].decode('utf-8', errors='replace')
        raise RuntimeError(f'Non-JSON response (status={status}, ct={ct}): {snippet}') from e
    if isinstance(obj, dict) and obj.get('error'):
        raise RuntimeError(f"ArcGIS error: {obj['error']}")
    return obj

def detect_country_field(fields: list[dict]) -> str:
    names = {f['name'].upper(): f['name'] for f in fields}
    for cand in ['COUNTRY_CODE', 'MS', 'ISO3', 'COUNTRY', 'CNTRY_CODE']:
        if cand in names:
            return names[cand]
    # fallback: any field containing country
    for f in fields:
        n = f['name']
        if 'country' in n.lower() and f.get('type','').lower() in ('esrifieldtypestring','esrifieldtypeString','string'):
            return n
    raise RuntimeError(f'Cannot identify country field. Available fields: {[f["name"] for f in fields]}')

def list_services() -> dict:
    return http_get_json(SERVICES_ROOT, {'f': 'json'})

def pick_layer(service_meta: dict) -> dict:
    layers = service_meta.get('layers') or []
    tables = service_meta.get('tables') or []
    # prefer polygon layer named like NaturaSite_polygon / Natura2000
    best = None
    for lyr in layers:
        name = (lyr.get('name') or '').lower()
        geom = None
        # we need to fetch layer meta later; use name heuristics
        score = 0
        if 'natura' in name and ('site' in name or 'polygon' in name):
            score += 5
        if 'polygon' in name:
            score += 3
        if 'point' in name:
            score -= 3
        if score > 0 and (best is None or score > best[0]):
            best = (score, lyr)
    if best:
        return best[1]
    if len(layers) == 1:
        return layers[0]
    if layers:
        # prefer largest id 0 polygon-ish fallback
        return layers[0]
    raise RuntimeError(f'No layers found in service: layers={layers} tables={tables}')

def query_features(layer_url: str, where: str, out_fields: str, page_size: int) -> tuple[list[dict], dict]:
    # count first
    count_obj = http_get_json(layer_url + '/query', {
        'where': where,
        'returnCountOnly': 'true',
        'f': 'json',
    })
    total = count_obj.get('count')
    if total is None:
        raise RuntimeError(f'Count query returned no count: {count_obj}')

    features = []
    offset = 0
    exceeded = True
    page_meta = []
    while True:
        params = {
            'where': where,
            'outFields': out_fields,
            'returnGeometry': 'true',
            'outSR': '4326',  # request WGS84; will reproject locally to EPSG:3035 for area calcs
            'resultOffset': offset,
            'resultRecordCount': page_size,
            'f': 'geojson',
        }
        obj = http_get_json(layer_url + '/query', params)
        if obj.get('type') != 'FeatureCollection':
            # try json format
            params['f'] = 'json'
            obj = http_get_json(layer_url + '/query', params)
            batch = obj.get('features') or []
            # convert esri json to geojson-like is complex; prefer geojson
            raise RuntimeError(f'Expected GeoJSON FeatureCollection, got keys={list(obj.keys())[:10]}')
        batch = obj.get('features') or []
        features.extend(batch)
        exceeded = bool(obj.get('properties', {}).get('exceededTransferLimit')) or bool(obj.get('exceededTransferLimit'))
        page_meta.append({'offset': offset, 'returned': len(batch), 'exceededTransferLimit': exceeded})
        print(f'  page offset={offset} returned={len(batch)} total_so_far={len(features)}/{total}')
        if len(batch) == 0:
            break
        offset += len(batch)
        # stop conditions
        if len(features) >= total:
            break
        if not exceeded and len(batch) < page_size:
            # some services omit exceededTransferLimit; be safe
            if len(features) >= total:
                break
        # guardrail
        if offset > total + page_size * 5:
            raise RuntimeError(f'Pagination runaway: offset={offset} total={total}')
        time.sleep(0.1)
    return features, {'expected_count': total, 'retrieved_count': len(features), 'pages': page_meta}

def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    meta = {
        'dataset': 'Natura 2000 end 2024 (vector) - Romania subset',
        'record_page': 'https://www.eea.europa.eu/en/datahub/datahubitem-view/6fc8ad2d-195d-40f4-bdec-576e7d1268e4',
        'doi': 'https://doi.org/10.2909/95e717d4-81dc-415d-a8f0-fecdf7e686b0',
        'expected_reference_year': 2024,
        'source_type': 'EEA ArcGIS REST API (polygon geometries)',
        'licence': 'EEA standard re-use policy (unless otherwise indicated)',
        'extraction_date': datetime.date.today().isoformat(),
        'extraction_started_at': now_iso(),
        'country_filter': 'RO',
        'service_candidates': SERVICE_CANDIDATES,
        'services_root': SERVICES_ROOT,
    }

    # Discover / select service
    selected = None
    errors = []
    service_meta = None
    try:
        services = list_services()
        meta['services_root_response'] = {k: services.get(k) for k in ('currentVersion','folders','services') if k in services}
    except Exception as e:
        meta['services_root_error'] = str(e)
        services = None
        errors.append({'stage': 'list_services', 'error': str(e)})

    candidates = list(SERVICE_CANDIDATES)
    # also try to discover natura 2024 services from root listing
    if services and isinstance(services.get('services'), list):
        for svc in services['services']:
            name = svc.get('name','')
            stype = svc.get('type','')
            if 'natura' in name.lower() and '2024' in name.lower() and stype.lower() == 'mapserver':
                url = f"https://bio.discomap.eea.europa.eu/arcgis/rest/services/{name}/MapServer"
                if url not in candidates:
                    candidates.insert(0, url)

    for url in candidates:
        try:
            print(f'Trying service: {url}')
            service_meta = http_get_json(url, {'f': 'json'})
            # basic sanity
            if 'layers' not in service_meta and 'error' not in service_meta:
                raise RuntimeError(f'Unexpected service response keys: {list(service_meta.keys())[:10]}')
            selected = url
            meta['selected_service'] = url
            meta['service_metadata'] = {
                'currentVersion': service_meta.get('currentVersion'),
                'serviceDescription': service_meta.get('serviceDescription'),
                'mapName': service_meta.get('mapName'),
                'maxRecordCount': service_meta.get('maxRecordCount'),
                'supportedQueryFormats': service_meta.get('supportedQueryFormats'),
                'layers': service_meta.get('layers'),
                'tables': service_meta.get('tables'),
                'spatialReference': service_meta.get('spatialReference'),
            }
            break
        except Exception as e:
            errors.append({'service': url, 'error': str(e)})
            print(f'  unavailable: {e}')

    if not selected:
        meta['status'] = 'NOT_DOWNLOADED'
        meta['errors'] = errors
        meta['extraction_finished_at'] = now_iso()
        meta['notes'] = [
            'EEA ArcGIS REST service endpoints were unavailable at extraction time (maintenance/disruption page or HTTP error).',
            'No Natura 2000 geometries were fabricated or downloaded from unofficial mirrors.',
            'Re-run this script when EEA discomap services are available.',
        ]
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False))
        print(json.dumps({'status': meta['status'], 'errors': errors[-2:]}, indent=2))
        return 2

    # pick layer
    layer = pick_layer(service_meta)
    layer_id = layer['id']
    layer_url = f'{selected}/{layer_id}'
    layer_meta = http_get_json(layer_url, {'f': 'json'})
    fields = layer_meta.get('fields') or []
    country_field = detect_country_field(fields)
    max_rc = layer_meta.get('maxRecordCount') or service_meta.get('maxRecordCount') or PAGE_SIZE
    page_size = min(int(max_rc), 2000) if max_rc else PAGE_SIZE
    meta['selected_layer'] = {
        'id': layer_id,
        'name': layer.get('name'),
        'url': layer_url,
        'geometryType': layer_meta.get('geometryType'),
        'fields': [f.get('name') for f in fields],
        'maxRecordCount': max_rc,
        'country_field': country_field,
        'extent': layer_meta.get('extent'),
    }

    # Build RO filter. Some services use 'RO', others 'ROM' etc; inspect domain/values if needed.
    # First try RO.
    where = f"{country_field}='RO'"
    # verify count
    try:
        count_obj = http_get_json(layer_url + '/query', {'where': where, 'returnCountOnly': 'true', 'f': 'json'})
        total = count_obj.get('count')
    except Exception as e:
        errors.append({'stage': 'count', 'where': where, 'error': str(e)})
        total = None
    if not total:
        # try alternatives
        for alt in ["'ROM'", "'Romania'"]:
            where_alt = f"{country_field}={alt}"
            try:
                count_obj = http_get_json(layer_url + '/query', {'where': where_alt, 'returnCountOnly': 'true', 'f': 'json'})
                t = count_obj.get('count')
                if t:
                    where, total = where_alt, t
                    break
            except Exception:
                pass
    if not total:
        meta['status'] = 'ERROR_NO_RO_FEATURES'
        meta['errors'] = errors
        meta['extraction_finished_at'] = now_iso()
        META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False))
        print('No RO features found', file=sys.stderr)
        return 1

    meta['query'] = {'where': where, 'outSR': 4326, 'page_size': page_size}
    print(f'Fetching {total} RO features from {layer_url}')
    features, page_report = query_features(layer_url, where, '*', page_size)
    meta['pagination'] = page_report

    # Verify
    retrieved = len(features)
    expected = page_report['expected_count']
    meta['verification'] = {
        'expected_count': expected,
        'retrieved_count': retrieved,
        'complete': retrieved == expected,
        'unique_sitecodes': None,
    }
    # compute unique sitecodes if present
    sitecodes = set()
    for feat in features:
        props = feat.get('properties') or {}
        for k in ('SITECODE', 'sitecode', 'Sitecode', 'SITECODE_'):
            if k in props and props[k]:
                sitecodes.add(str(props[k]))
                break
    if sitecodes:
        meta['verification']['unique_sitecodes'] = len(sitecodes)

    if retrieved != expected:
        meta['status'] = 'ERROR_INCOMPLETE'
        meta['errors'] = errors
        meta['extraction_finished_at'] = now_iso()
        META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False))
        print(f'Incomplete: expected {expected} got {retrieved}', file=sys.stderr)
        return 1

    # Write GeoPackage
    try:
        import geopandas as gpd
        from shapely.geometry import shape
    except Exception as e:
        meta['status'] = 'ERROR_MISSING_DEPS'
        meta['errors'] = errors + [{'stage': 'import', 'error': str(e)}]
        meta['extraction_finished_at'] = now_iso()
        META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False))
        print(str(e), file=sys.stderr)
        return 1

    gdf = gpd.GeoDataFrame.from_features(features, crs='EPSG:4326')
    # Ensure geometries are valid
    invalid_before = int((~gdf.geometry.is_valid).sum())
    meta['geometry'] = {
        'feature_count': int(len(gdf)),
        'crs_source': 'EPSG:4326 (requested from API)',
        'invalid_before_fix': invalid_before,
        'geometry_types': sorted(gdf.geometry.geom_type.dropna().unique().tolist()),
        'bounds_wgs84': [float(x) for x in gdf.total_bounds] if len(gdf) else None,
    }
    # Do not alter geometries except make_valid if needed? better preserve but note; make_valid done in processing.
    if OUT_GPKG.exists():
        OUT_GPKG.unlink()
    gdf.to_file(OUT_GPKG, layer=OUT_LAYER, driver='GPKG')
    meta['output'] = {
        'path': str(OUT_GPKG.relative_to(ROOT)),
        'layer': OUT_LAYER,
        'format': 'GPKG',
        'sha256': sha256(OUT_GPKG),
        'bytes': OUT_GPKG.stat().st_size,
    }
    meta['status'] = 'OK'
    meta['errors'] = errors
    meta['extraction_finished_at'] = now_iso()
    META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False))
    print(json.dumps({'status': 'OK', 'output': meta['output'], 'verification': meta['verification']}, indent=2))
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
