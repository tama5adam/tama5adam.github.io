# Data sources

This document defines the production sources and provenance requirements. Real Eurostat tourism extracts are implemented; other sources remain planned.

## 1. GBIF — bird occurrence data
- Purpose: bird biodiversity observations for Romania (class Aves), 2022–2025.
- Status: implemented real dataset. See `docs/data-sources/gbif-birds.md`.
- Download: GBIF occurrence download API, key `0005290-261203113834103`, DOI `10.15468/dl.b3f34h`.
- Key fields: gbifID, species/scientificName, decimalLatitude/Longitude, eventDate, license, issues.
- Geographic resolution: point records; assigned to NUTS2 by spatial join to `data/boundaries/romania-nuts2.geojson`.
- Reference period: 2022-01-01 to 2025-12-31 (filter `year`).
- Provenance: store download key/DOI, query parameters, download timestamp, license.

## 2. Eurostat — tourism statistics
- Purpose: arrivals, overnight stays, accommodation capacity, population.
- Implemented real datasets:
  - `tour_occ_nin2m` — monthly overnight stays (NUTS 2 + national), 2022–2025. See `docs/data-sources/eurostat-tourism.md`.
  - `tour_occ_arn2` — annual tourist arrivals by NUTS 2 region and residence (TOTAL/DOM/FOR), 2022–2025. See `docs/data-sources/eurostat-arrivals.md`.
- Candidate datasets still planned: `tour_occ_nim` (monthly nights), `tour_occ_arm` (monthly arrivals), `tour_cap_nuts2` (capacity), `demo_r_d2jan` (population).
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
