# Protected area share (pipeline)

## Status
**Blocked (processing not completed):** pinned EEA vector source files are not available in this environment because official EEA endpoints were unavailable during acquisition (503 maintenance page). No county/NUTS2/national protected-area CSVs were generated and no values were fabricated/adjusted.

## Pinned sources (official)
- **EEA Natura 2000 end-2024 vector** (analytical geometry). DOI: https://doi.org/10.2909/95e717d4-81dc-415d-a8f0-fecdf7e686b0. Record: https://www.eea.europa.eu/en/datahub/datahubitem-view/6fc8ad2d-195d-40f4-bdec-576e7d1268e4
- **EEA NatDA (nationally designated areas, former CDDA)** compatible 2024 reference release (spatial). Record hub: https://www.eea.europa.eu/en/datahub/
- **Eurostat `sdg_15_20`** (terrestrial protected area, RO, annual, % and km²) for national validation only. DOI: 10.2908/sdg_15_20. API: https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/sdg_15_20
- **GISCO boundaries** (repo): `data/boundaries/romania-counties.geojson` (01M), NUTS2/national.

WMS is not used for analytical geometry.

## Acquisition (reproducible)
```bash
python3 scripts/data/download_protected_areas.py          # Eurostat (official API) + attempts EEA pinned downloads
python3 scripts/data/download_protected_areas.py --eurostat-only
```
- Eurostat: downloaded via official Statistics API with pinned params (`geo=RO, areaprot=TPA, freq=A, unit=PC|KM2`). Raw JSON + metadata stored in `data/raw/protected_areas/eurostat/`.
- EEA: script attempts pinned SDI direct-download candidates; on 2026-12-08 both `sdi.eea.europa.eu` and `bio.discomap.eea.europa.eu` returned a **503 “Temporary disruption to European Environment Agency online services”** maintenance page, so no analytical geometry was downloaded. The script writes `data/raw/protected_areas/natura2000_end2024/metadata.json` and `.../natda_2024/metadata.json` with manual-download instructions. Manual download is used only because the official endpoint was unavailable; keep pinned release and record URL/DOI/release/extraction date/licence/SHA256.

## Processing (when sources present)
```bash
python3 -m pip install -r scripts/requirements-protected-areas.txt
python3 scripts/data/process_protected_areas.py \
  --natura data/raw/protected_areas/natura2000_end2024/<file>.gpkg \
  --natda   data/raw/protected_areas/natda_2024/<file>.gpkg \
  --reference-year 2024
```
Method (fixed): EPSG:3035 equal-area; terrestrial-only; **dissolved union** of Natura 2000 + NatDA (no double counting); intersect with GISCO 01M counties; land denominator from county geometry (EPSG:3035); NUTS2/national = area-weighted `sum(protected_km2)/sum(land_km2)*100`. Distinction between Natura 2000 and NatDA preserved as source components; combined indicator uses dissolved union.

## Validation
- Compare national GIS-derived % with Eurostat `sdg_15_20` (RO, latest). Report absolute percentage-point and km² difference.
- **Never adjust county values to force agreement.**
- Current reference (downloaded): sdg_15_20 RO 2023 = **23.5%** (55,898 km²). GIS result pending source files.

## Outputs (expected)
- `data/processed/protected_areas/protected_area_share_county.csv` (42)
- `data/processed/protected_areas/protected_area_share_nuts2.csv` (8)
- `data/processed/protected_areas/protected_area_share_national.csv` (1)
- `data/processed/protected_areas/validation.json`

## Frontend
Not integrated until processing + validation succeed.
