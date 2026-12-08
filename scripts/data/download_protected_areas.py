#!/usr/bin/env python3
"""Download pinned protected-area source datasets (official endpoints where available).

Pinned targets (do NOT use "latest" aliases for processing outputs):
- Eurostat sdg_15_20 (RO, terrestrial, annual) via Eurostat Statistics API (JSON-stat 2.0) — validation only.
- EEA Natura 2000 end-2024 vector (version end 2024) via EEA SDI direct download.
- EEA NatDA (nationally designated areas, former CDDA) compatible 2024 reference release via EEA SDI/direct package.

Notes:
- EEA sdi.eea.europa.eu / bio.discomap.eea.europa.eu may be temporarily unavailable (503 maintenance page).
- WMS endpoints are intentionally NOT used (visualization only, not analytical geometry).
- If an official endpoint is unavailable, use pinned manual download and record metadata (see README in data/raw/protected_areas/).
"""
from __future__ import annotations
import argparse, datetime, hashlib, json, pathlib, sys, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / 'data/raw/protected_areas'
UA = {'User-Agent': 'ecointelligence-protected-areas/1.0 (+https://github.com)'}

# Pinned EEA SDI resource IDs (from dataset metadata records). Verify before use.
NATURA2000_END2024 = {
  'dataset': 'Natura 2000 end 2024 (vector)',
  'record_page': 'https://www.eea.europa.eu/en/datahub/datahubitem-view/6fc8ad2d-195d-40f4-bdec-576e7d1268e4',
  'doi': 'https://doi.org/10.2909/95e717d4-81dc-415d-a8f0-fecdf7e686b0',
  # Direct download pattern used by EEA SDI (resource id may change on repackage; keep pinned once resolved):
  'direct_download_candidates': [
    # Example patterns; resolve actual file id from record metadata when service is up.
    'https://sdi.eea.europa.eu/data/95e717d4-81dc-415d-a8f0-fecdf7e686b0',
  ],
  'expected_reference_year': 2024,
  'format': 'GPKG/SHP (vector)',
  'licence': 'EEA standard re-use policy (unless otherwise indicated)',
}
NATDA = {
  'dataset': 'EEA NatDA (nationally designated areas, former CDDA), Romania-compatible reference release',
  'record_page': 'https://www.eea.europa.eu/en/datahub/datahubitem-view/f60cec02-4cf9-4bf9-a781-3ad10f3e17d2',  # verify
  'direct_download_candidates': [
    # Resolve pinned package URL from record metadata when service is up.
  ],
  'expected_reference_year': 2024,
  'format': 'GPKG/SHP/CSV (per release)',
  'licence': 'EEA standard re-use policy (unless otherwise indicated)',
}
EUROSTAT = {
  'dataset': 'sdg_15_20 Surface of the terrestrial protected areas',
  'doi': '10.2908/sdg_15_20',
  'api': 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/sdg_15_20',
  'params': {'geo': 'RO', 'unit': ['PC', 'KM2'], 'freq': 'A', 'areaprot': 'TPA'},
}


def sha256(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def fetch(url: str, dest: pathlib.Path, timeout=120) -> dict:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read()
        status = getattr(r, 'status', 200)
        ct = r.headers.get('Content-Type')
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return {'url': url, 'status': status, 'content_type': ct, 'bytes': len(data), 'sha256': sha256(dest)}


def download_eurostat() -> None:
    out = RAW / 'eurostat'
    out.mkdir(parents=True, exist_ok=True)
    results = []
    for unit in EUROSTAT['params']['unit']:
        params = dict(EUROSTAT['params'])
        params['unit'] = unit
        q = '&'.join(f'{k}={v}' for k, v in params.items())
        url = EUROSTAT['api'] + '?' + q
        dest = out / f"sdg_15_20_RO_{unit}_A_TPA.json"
        results.append(fetch(url, dest))
        print(f"ok eurostat {unit} -> {dest.relative_to(ROOT)} ({dest.stat().st_size} bytes)")
    meta = {
        **EUROSTAT,
        'extraction_date': datetime.date.today().isoformat(),
        'files': [str((out / f"sdg_15_20_RO_{u}_A_TPA.json").relative_to(ROOT)) for u in EUROSTAT['params']['unit']],
        'note': 'National validation only; never used to adjust county values.',
        'results': results,
    }
    (out / 'metadata.json').write_text(json.dumps(meta, indent=2))
    print(f"wrote { (out/'metadata.json').relative_to(ROOT) }")


def try_download(name: str, spec: dict, dest_dir: pathlib.Path) -> None:
    dest_dir.mkdir(parents=True, exist_ok=True)
    errors = []
    for url in spec.get('direct_download_candidates', []):
        try:
            fname = url.rstrip('/').split('/')[-1] or f'{name}.bin'
            dest = dest_dir / fname
            res = fetch(url, dest)
            # EEA outage returns 200 with HTML maintenance page; detect it.
            head = dest.read_bytes()[:200].lower()
            if b'temporary disruption to european environment agency' in head or b'504 gateway' in head:
                errors.append({'url': url, 'error': 'EEA service disruption/maintenance page returned'})
                dest.unlink(missing_ok=True)
                continue
            meta = {**spec, 'extraction_date': datetime.date.today().isoformat(), 'download': res}
            (dest_dir / 'metadata.json').write_text(json.dumps(meta, indent=2))
            print(f"ok {name} -> {dest.relative_to(ROOT)}")
            return
        except Exception as e:
            errors.append({'url': url, 'error': str(e)})
    meta = {
        **spec,
        'extraction_date': datetime.date.today().isoformat(),
        'status': 'NOT_DOWNLOADED',
        'errors': errors,
        'manual_download_instructions': [
            'Open record_page in a browser when EEA services are available.',
            'Download the pinned reference-year package (vector). Do not use WMS.',
            f'Place file(s) in {dest_dir.relative_to(ROOT)}/ and update this metadata.json with filename, sha256, source URL, DOI, release, extraction date, licence.',
        ],
    }
    (dest_dir / 'metadata.json').write_text(json.dumps(meta, indent=2))
    print(f"warn {name}: no official endpoint available; wrote manual-download metadata")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--eurostat-only', action='store_true')
    args = ap.parse_args()
    download_eurostat()
    if not args.eurostat_only:
        try_download('natura2000_end2024', NATURA2000_END2024, RAW / 'natura2000_end2024')
        try_download('natda_2024', NATDA, RAW / 'natda_2024')
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
