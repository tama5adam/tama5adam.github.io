# GBIF birds — real occurrence data

## Status
- **Data type:** REAL GBIF occurrence data.
- **Scope:** Aves, Romania, 2022–2025.
- **Dashboard status:** Integrated into the Biodiversity page in real mode. Mock mode remains unchanged.
- **Download key:** `0005290-261203113834103`
- **DOI:** `10.15468/dl.b3f34h`
- **Raw file:** `data/raw/gbif/0005290-261203113834103.zip`
- **Raw metadata:** `data/raw/gbif/0005290-261203113834103.metadata.json`

## Download
- API: `https://api.gbif.org/v1/occurrence/download/request`
- Format: `SIMPLE_CSV`
- Predicate: `COUNTRY=RO`, `TAXON_KEY=212`, `YEAR in 2022..2025`
- Authentication: `GBIF_USER`, `GBIF_PASSWORD`, `GBIF_EMAIL` environment variables only.
- The full dataset was downloaded through the asynchronous GBIF download API, not paginated occurrence search.

## Processing
- Script: `scripts/data/process_gbif_birds.py`
- Boundary file: `data/boundaries/romania-nuts2.geojson`
- Assignment: point-in-polygon to RO11, RO12, RO21, RO22, RO31, RO32, RO41, RO42.
- No records were silently discarded. Unassigned and missing-coordinate records remain in `bird_observations.csv` with `data_status` and in `nuts2_assignment_quality.csv`.

## Counts
| Metric | Count |
|---|---:|
| Downloaded records | 433,836 |
| Processed records | 433,836 |
| Valid assigned to NUTS2 | 420,285 |
| Assignment rate | 96.88% |
| Unassigned NUTS2 | 13,538 |
| Missing coordinates | 13 |
| Duplicate GBIF IDs | 0 |
| Invalid coordinates | 0 |
| Outside Romania | 0 |

## Output files
- `data/processed/gbif/bird_observations.csv`
- `data/processed/gbif/bird_richness_annual.csv`
- `data/processed/gbif/bird_seasonality_monthly.csv`
- `data/processed/gbif/bird_species_regional.csv`
- `data/processed/gbif/bird_species_monthly.csv`
- `data/processed/gbif/nuts2_assignment_quality.csv`
- `data/processed/gbif/validation.json`

## Dashboard indicators
- Observed bird species richness by NUTS2 region.
- Bird occurrence records by region.
- Monthly bird observation seasonality.
- Regional species comparison.
- Year and region filtering.
- GBIF occurrence-based labels and sampling-effort caveats.

## Scientific limitations
- Occurrence counts are recording effort, not bird abundance or population.
- Observed richness is not complete species richness.
- eBird and other citizen-science platforms dominate the dataset.
- Regional and yearly comparisons require explicit effort caveats.
- Real-mode BBI is an exploratory occurrence-based diversity index, not abundance or ecosystem health. See `docs/data-sources/bbi-methodology.md`.