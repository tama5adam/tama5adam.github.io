# Data sources (planned)

No external data is downloaded in this phase. This document defines the intended production sources and provenance requirements.

## 1. GBIF — bird occurrence data
- Purpose: bird biodiversity observations for Romania (class Aves), 2022–2025.
- Expected access: GBIF occurrence API / download API (download key recorded).
- Key fields: gbifID, species/scientificName, decimalLatitude/Longitude, eventDate, license, issues.
- Geographic resolution: point records; assigned to NUTS2/county by spatial join to GISCO boundaries.
- Reference period: 2022-01-01 to 2025-12-31 (filter `year`).
- Provenance: store download key/DOI, query parameters, download timestamp, checksum, license.

## 2. Eurostat — tourism statistics
- Purpose: arrivals, overnight stays, accommodation capacity, population.
- Candidate datasets (confirm at download time): `tour_occ_nim` (monthly nights), `tour_occ_arm` (monthly arrivals), `tour_occ_nin2`/`tour_occ_arn2` or NUTS2 equivalents, `tour_cap_nuts2` (capacity), `demo_r_d2jan` (population).
- Geographic resolution: national / NUTS2 / county where available.
- Reference period: 2022–2025, monthly and annual.
- Provenance: dataset code, API URL, filters, extraction date, version/reference period.

## 3. EEA — protected areas / Natura 2000
- Purpose: protected area coverage by region.
- Candidate sources: EEA Natura 2000 / CDDA datasets (tabular + spatial).
- Geographic resolution: spatial polygons aggregated to NUTS2/county.
- Reference period: explicit reference year/snapshot; treated as static unless a newer snapshot is imported.
- Provenance: dataset name, download URL, snapshot/version date, method note.

## 4. GISCO — geographical boundaries
- Purpose: authoritative boundaries for national/NUTS2/county maps and spatial joins.
- Source: Eurostat GISCO distribution (NUTS/RG, 4326).
- Geographic resolution: NUTS0/2/3 (counties approximated by NUTS3 where used; document exact mapping).
- Reference period: boundary vintage (e.g. 2021/2024) recorded in manifest.
- Provenance: file URL, vintage, CRS, download date, checksum.

## Provenance manifest (required for every raw download)
Each download writes a manifest JSON with: `downloaded_at`, `url`, `request_parameters`, `checksum_sha256`, `file_name`, `source`, `license`, `notes`.
