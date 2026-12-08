# Protected areas raw data (pinned)

This folder holds **pinned** source files for the protected-area-share indicator.
Do **not** use WMS services for analytical geometry (visualization only).

## Required sources (pinned)
- **EEA Natura 2000 end-2024 vector** (reference year 2024). DOI: https://doi.org/10.2909/95e717d4-81dc-415d-a8f0-fecdf7e686b0
  Record: https://www.eea.europa.eu/en/datahub/datahubitem-view/6fc8ad2d-195d-40f4-bdec-576e7d1268e4
- **EEA NatDA (nationally designated areas, former CDDA)** compatible 2024 reference release (Romania coverage), spatial package.
  Record hub: https://www.eea.europa.eu/en/datahub/ (NatDA / nationally designated areas)
- **Eurostat `sdg_15_20`** (RO, `TPA`, annual, PC+KM2) — **national validation only**. DOI: 10.2908/sdg_15_20

## Reproducible acquisition
```bash
python3 scripts/data/download_protected_areas.py          # Eurostat + attempt EEA direct downloads
python3 scripts/data/download_protected_areas.py --eurostat-only
```

The script downloads Eurostat via the official Statistics API and records metadata.
For EEA, it attempts pinned SDI direct-download candidates; when EEA services are unavailable it writes `metadata.json` with manual-download instructions. Manual download is acceptable only when the official endpoint is unavailable/unstable — keep the pinned version and record URL/DOI/release/extraction date/licence/SHA256.

## After manual EEA download
Place the pinned vector packages under:
- `data/raw/protected_areas/natura2000_end2024/`
- `data/raw/protected_areas/natda_2024/`

Update each `metadata.json` with: `source_url`, `doi`, `release/version`, `extraction_date`, `licence`, local filename(s), `sha256`.

Then run processing:
```bash
python3 -m pip install -r scripts/requirements-protected-areas.txt
python3 scripts/data/process_protected_areas.py
```
