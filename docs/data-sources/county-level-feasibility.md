# County-level feasibility — Romania (REAL data)

## Status
- **Investigation only.** No frontend, existing dataset, or dashboard architecture was modified.
- **Study period:** 2022–2025.
- **Geographic units:** 41 counties plus Bucharest = 42 units.
- **Investigation date:** 2026-12-06.
- **Full datasets:** Not downloaded. Existing processed data and source documentation were used.

## Existing geographic architecture
The repository currently stores and displays tourism and GBIF indicators at NUTS2/national level:

- `data/processed/eurostat/tourism_nights_monthly.csv` — NUTS2 monthly overnight stays.
- `data/processed/eurostat/tourism_arrivals_annual.csv` — NUTS2 annual arrivals.
- `data/processed/eurostat/tourism_arrivals_by_accommodation.csv` — NUTS2 arrivals by accommodation type.
- `data/processed/gbif/bird_observations.csv` — GBIF observations with NUTS2 `region_code`.
- `data/processed/gbif/bird_species_monthly.csv` — NUTS2 monthly species counts.
- `data/processed/gbif/bird_species_regional.csv` — NUTS2 species-region counts.
- `data/processed/gbif/bird_datasets_annual.csv` — NUTS2 dataset counts.

The frontend already has a 42-county mapping in `assets/js/config.js`:

- `NUTS2_REGIONS` contains 8 regions and their member counties.
- `COUNTIES` contains 42 county codes, names, NUTS2 parent, and population.
- `data/boundaries/romania-counties.geojson` contains 42 county polygons with NUTS3 `NUTS_ID`.
- `data/boundaries/romania-nuts2.geojson` contains 8 NUTS2 polygons.

County NUTS3 codes map to NUTS2 by their first four characters. Bucharest is `RO321`; Ilfov is `RO322`; both are in `RO32`.

## Data source comparison

| Indicator | Current NUTS2 source | County-level source | Frequency | Resolution | County availability | Key limitations | Recommended level |
|---|---|---|---|---|---|---|---|
| Tourism arrivals | Eurostat `tour_occ_arn2` | INS TEMPO `TUR104F`, `TUR104H`, `TUR104E` | Monthly/annual | 42 counties | Available from 2010; 2022–2025 covered | Monthly tables cover establishments with 10+ bed-places; 2021–2022 revised | County for domestic detail; NUTS2 for Eurostat comparability |
| Tourism overnight stays | Eurostat `tour_occ_nin2m` | INS TEMPO `TUR105G`, `TUR105H` | Monthly/annual | 42 counties | Available from 2010; 2022–2025 covered | Same 10+ bed-place scope; revisions | County for domestic detail; NUTS2 for Eurostat comparability |
| Accommodation capacity | Not in current processed data | INS TEMPO `TUR103E`, `TUR103F`, `TUR102D` | Monthly/annual | 42 counties | Available from 2010 | Capacity in beds-days; not directly comparable to arrivals | County context |
| GBIF birds | Existing NUTS2 assignment | Point-in-polygon county assignment | Monthly/annual | 42 counties | 97.17% of coordinate records assigned | Recording effort, not abundance; 70/168 county-years have <12 months | County exploratory; NUTS2 canonical |
| Protected areas | Derived NUTS2 | EEA Natura 2000 polygon intersection | Annual/irregular | 606 Romanian sites | County intersection feasible | Overlapping designations; dissolve required | County area/share; NUTS2 summary |
| Land cover | Derived NUTS2 | CORINE Land Cover county aggregation | 6-yearly | 25 ha MMU / 100 m raster | County aggregation feasible | Latest status year is 2018; no annual 2022–2025 coverage | County context; NUTS2 temporal comparison |

## GBIF county assignment

### Method
A pure-Python point-in-polygon check was run against `data/boundaries/romania-counties.geojson` for all coordinate-bearing rows in `data/processed/gbif/bird_observations.csv`. No shapely/pyproj dependency was used.

### Assignment totals
| Metric | Value |
|---|---:|
| Total GBIF rows | 433,836 |
| Missing coordinates | 13 |
| Assigned to a county | 421,542 |
| Unassigned/outside counties | 12,281 |
| Assignment rate, all rows | 97.17% |
| Assignment rate, coordinate rows | 97.17% |
| Rows where county NUTS2 differs from stored `region_code` | 114 |

The existing NUTS2 processed data contains 420,285 valid assigned records. County assignment produces 421,542 records because the point-in-polygon check resolves 114 records differently from the stored NUTS2 `region_code`; the difference is small but should be preserved as an assignment-quality note rather than silently reconciled.

### Coverage statistics
| Metric | Value |
|---|---:|
| County-year combinations | 168 |
| County-years with 12 months | 98 |
| County-years with <12 months | 70 |
| Records per county-year, min / median / max | 26 / 655 / 30,561 |
| Species per county-year, min / median / max | 14 / 127 / 285 |
| Months per county-year, min / median / max | 3 / 12 / 12 |
| Datasets per county-year, min / max | 1 / 10 |

County-years with 12 months by year:

| Year | County-years with 12 months |
|---|---:|
| 2022 | 16 / 42 |
| 2023 | 21 / 42 |
| 2024 | 30 / 42 |
| 2025 | 31 / 42 |

### Availability by county and year
Each cell is `records / unique species / months with records`.

| County | NUTS3 | 2022 | 2023 | 2024 | 2025 |
|---|---|---:|---:|---:|---:|
| BH Bihor | RO111 | 589 / 144 / 11 | 694 / 133 / 11 | 1244 / 169 / 12 | 1474 / 180 / 12 |
| BN Bistriţa-Năsăud | RO112 | 102 / 47 / 9 | 158 / 73 / 8 | 328 / 86 / 10 | 309 / 98 / 12 |
| CJ Cluj | RO113 | 3825 / 194 / 12 | 10623 / 205 / 12 | 13706 / 223 / 12 | 11996 / 217 / 12 |
| MM Maramureş | RO114 | 183 / 68 / 7 | 423 / 105 / 12 | 354 / 93 / 12 | 307 / 88 / 9 |
| SM Satu Mare | RO115 | 60 / 38 / 3 | 26 / 19 / 4 | 248 / 97 / 8 | 261 / 93 / 7 |
| SJ Sălaj | RO116 | 456 / 107 / 9 | 405 / 103 / 10 | 729 / 103 / 11 | 983 / 123 / 11 |
| AB Alba | RO121 | 271 / 68 / 12 | 893 / 135 / 10 | 1466 / 165 / 12 | 1125 / 163 / 12 |
| BV Braşov | RO122 | 3135 / 202 / 12 | 8710 / 228 / 12 | 10800 / 228 / 12 | 15362 / 232 / 12 |
| CV Covasna | RO123 | 424 / 106 / 11 | 5575 / 181 / 12 | 2584 / 154 / 12 | 2984 / 163 / 12 |
| HR Harghita | RO124 | 1022 / 161 / 11 | 1598 / 175 / 12 | 1729 / 179 / 12 | 1945 / 164 / 12 |
| MS Mureş | RO125 | 3820 / 153 / 12 | 3509 / 180 / 12 | 5643 / 225 / 12 | 6768 / 216 / 12 |
| SB Sibiu | RO126 | 904 / 139 / 12 | 1963 / 168 / 12 | 4671 / 210 / 12 | 5146 / 227 / 12 |
| BC Bacău | RO211 | 362 / 101 / 10 | 335 / 111 / 9 | 831 / 153 / 12 | 657 / 124 / 11 |
| BT Botoşani | RO212 | 59 / 27 / 8 | 470 / 125 / 10 | 639 / 95 / 11 | 379 / 90 / 12 |
| IS Iaşi | RO213 | 773 / 141 / 12 | 1487 / 180 / 12 | 970 / 166 / 12 | 2412 / 188 / 12 |
| NT Neamţ | RO214 | 272 / 92 / 9 | 505 / 96 / 11 | 491 / 110 / 11 | 625 / 118 / 11 |
| SV Suceava | RO215 | 467 / 102 / 9 | 3173 / 204 / 10 | 836 / 120 / 12 | 1014 / 149 / 12 |
| VS Vaslui | RO216 | 104 / 48 / 8 | 219 / 76 / 9 | 93 / 46 / 9 | 653 / 123 / 12 |
| BR Brăila | RO221 | 1117 / 87 / 12 | 1278 / 176 / 12 | 744 / 160 / 12 | 748 / 155 / 12 |
| BZ Buzău | RO222 | 203 / 83 / 11 | 226 / 106 / 11 | 481 / 136 / 12 | 286 / 104 / 12 |
| CT Constanţa | RO223 | 4593 / 246 / 12 | 9812 / 272 / 12 | 14043 / 283 / 12 | 16120 / 285 / 12 |
| GL Galaţi | RO224 | 164 / 68 / 10 | 152 / 63 / 7 | 120 / 59 / 12 | 220 / 88 / 12 |
| TL Tulcea | RO225 | 9575 / 230 / 12 | 18945 / 246 / 12 | 24419 / 255 / 12 | 30561 / 255 / 12 |
| VN Vrancea | RO226 | 312 / 87 / 12 | 324 / 95 / 12 | 430 / 95 / 12 | 352 / 101 / 12 |
| AG Argeş | RO311 | 1436 / 125 / 12 | 1019 / 138 / 12 | 9799 / 157 / 12 | 20291 / 187 / 12 |
| CL Călăraşi | RO312 | 1594 / 152 / 11 | 4035 / 192 / 12 | 8689 / 190 / 12 | 10826 / 208 / 12 |
| DB Dâmboviţa | RO313 | 127 / 45 / 8 | 731 / 167 / 12 | 820 / 163 / 12 | 881 / 145 / 12 |
| GR Giurgiu | RO314 | 194 / 73 / 9 | 345 / 110 / 11 | 753 / 134 / 12 | 903 / 154 / 12 |
| IL Ialomiţa | RO315 | 538 / 146 / 12 | 1191 / 186 / 12 | 1104 / 180 / 12 | 1240 / 188 / 12 |
| PH Prahova | RO316 | 742 / 123 / 11 | 1334 / 163 / 12 | 2975 / 179 / 12 | 2104 / 153 / 12 |
| TR Teleorman | RO317 | 64 / 14 / 6 | 289 / 102 / 5 | 256 / 81 / 7 | 188 / 77 / 8 |
| B Bucureşti | RO321 | 5397 / 201 / 12 | 5621 / 177 / 12 | 8089 / 202 / 12 | 12861 / 223 / 12 |
| IF Ilfov | RO322 | 462 / 105 / 12 | 512 / 116 / 12 | 698 / 136 / 12 | 1033 / 137 / 12 |
| DJ Dolj | RO411 | 112 / 48 / 9 | 174 / 85 / 7 | 549 / 119 / 11 | 1072 / 131 / 11 |
| GJ Gorj | RO412 | 155 / 70 / 6 | 226 / 88 / 7 | 305 / 98 / 7 | 165 / 74 / 10 |
| MH Mehedinţi | RO413 | 72 / 38 / 4 | 30 / 26 / 6 | 609 / 127 / 9 | 524 / 95 / 10 |
| OT Olt | RO414 | 162 / 60 / 8 | 414 / 143 / 8 | 412 / 135 / 10 | 432 / 105 / 10 |
| VL Vâlcea | RO415 | 418 / 127 / 9 | 283 / 100 / 9 | 646 / 142 / 12 | 951 / 147 / 12 |
| AR Arad | RO421 | 348 / 62 / 10 | 204 / 78 / 10 | 427 / 125 / 11 | 559 / 132 / 12 |
| CS Caraş-Severin | RO422 | 382 / 116 / 12 | 478 / 116 / 12 | 384 / 104 / 12 | 1086 / 147 / 12 |
| HD Hunedoara | RO423 | 155 / 59 / 6 | 473 / 109 / 11 | 419 / 109 / 12 | 712 / 127 / 11 |
| TM Timiş | RO424 | 546 / 91 / 12 | 494 / 119 / 12 | 887 / 120 / 12 | 2555 / 181 / 12 |

### Interpretation
County assignment is technically feasible and covers all 42 units. However, county-level GBIF values are strongly affected by recording effort:

- The highest county-year has 30,561 records; the lowest has 26.
- Species richness ranges from 14 to 285 per county-year.
- 70 of 168 county-years lack at least one month.
- Dataset counts range from 1 to 10 per county-year.

These differences are not evidence of real biodiversity differences. Occurrence counts must not be interpreted as abundance, and observed richness is not complete species richness.

## Tourism county availability

### Eurostat
Current Eurostat extracts are NUTS2/national only:

- `tour_occ_nin2m` — monthly overnight stays.
- `tour_occ_arn2` — annual arrivals.
- `tour_occ_arn2_by_accommodation` — annual arrivals by accommodation type.

Eurostat does not provide Romanian county-level tourism in these extracts. County tourism must come from INS TEMPO.

### INS TEMPO
Relevant county-level tables:

| Table | Content | Frequency | Geography |
|---|---|---|---|
| `TUR104F` | Arrivals by accommodation type, tourist type | Monthly | Macroregions, development regions, counties |
| `TUR104H` | Arrivals by establishment type | Monthly | Counties and localities |
| `TUR104E` | Arrivals by establishment type | Annual | Counties and localities |
| `TUR105G` | Overnight stays by tourist type | Monthly | Macroregions, development regions, counties |
| `TUR105H` | Overnight stays by establishment type | Monthly | Counties and localities |
| `TUR103E` | Monthly accommodation capacity in function | Monthly | Macroregions, development regions, counties |
| `TUR103F` | Monthly accommodation capacity in function | Monthly | Counties and localities |
| `TUR102D` | Existing accommodation capacity | Annual | Macroregions, development regions, counties |

Coverage notes from INS:

- Data are available starting with 2010.
- Monthly data cover accommodation establishments with an existing capacity of 10 bed-places or more.
- Annual data cover establishments with 5 bed-places or more.
- 2021 and 2022 data were revised to include arrivals and overnight stays in apartments and rooms for rent.
- TEMPO tables are updated regularly; exact missing-observation counts for 2022–2025 by county were not extracted and would require a TEMPO query.

County tourism is therefore feasible and likely more complete than county GBIF, but it is not yet represented in the repository.

## Protected areas

### Sources
- Romanian Ministry of Environment GIS portal: `https://mmediu.ro/portal-gis/date-spatiale/natura-2000`
- EEA Natura 2000 spatial data: `https://www.eea.europa.eu/data-and-maps/data/natura-14/natura-2000-spatial-data`
- EEA 2024 vector release: SHP and GeoPackage, EPSG:3035, annual update.
- ANMAP reports 606 Romanian Natura 2000 sites: 171 SPAs, 213 SCIs, and 222 SACs.

### County feasibility
County-level protected-area area and share are feasible by intersecting Natura 2000 polygons with `data/boundaries/romania-counties.geojson`.

Required handling:

- Dissolve overlapping SPAs/SCIs/SACs before summing area to avoid double counting.
- Store `designation_types` separately from total area.
- Use `geo_level=county` in `data/schemas/protected_areas.schema.json`, which already permits `county`.
- `scripts/process_protected_areas.py` is currently a scaffold and would need implementation.

No local protected-area dataset is present, so this remains a source-level feasibility finding.

## Land cover

CORINE Land Cover is county-aggregatable but temporally coarse:

- Latest status dataset is CLC 2018.
- Update frequency is 6-yearly.
- Minimum mapping unit is 25 ha for areal phenomena.
- Raster resolution is 100 m; vector is available as GDB/GeoPackage.
- No 2022–2025 annual land-cover layer exists.

County land-cover shares are feasible for context, but they cannot be treated as annual indicators for the study period.

## Dual-architecture assessment

A dual NUTS2/county architecture is feasible:

- Keep NUTS2 as the canonical level for cross-regional comparison, BBI, and Eurostat alignment.
- Add county as an optional drill-down for INS TEMPO tourism and GBIF exploratory analysis.
- Use `geo_level` to keep `national`, `nuts2`, and `county` rows separate.
- Preserve assignment-quality fields for GBIF county assignment, including unassigned and NUTS2-mismatch counts.
- Display month coverage, record counts, and dataset counts alongside county GBIF values.
- Do not mix real county data with mock/simulated data.

## Recommendation

**Do not replace NUTS2 with county-level analysis. Add county-level as an optional second level.**

Recommended sequence:

1. Add INS TEMPO county tourism processing for arrivals and overnight stays.
2. Add GBIF county assignment as an exploratory layer with effort and coverage warnings.
3. Add Natura 2000 county area/share after overlap dissolution.
4. Add CORINE county land-cover context as a static 2018 layer.
5. Keep NUTS2 canonical for BBI, Eurostat comparisons, and any indicator where county effort or temporal coverage is incomplete.

## Sources
- INS TEMPO tourism tables: `http://statistici.insse.ro/tempoins/index.jsp?ind=TUR104F&lang=en&page=tempo3`
- INS TEMPO arrivals by county/locality: `http://statistici.insse.ro/tempoins/index.jsp?ind=TUR104H&lang=en&page=tempo3`
- INS TEMPO overnight stays: `http://statistici.insse.ro/tempoins/index.jsp?ind=TUR105G&lang=en&page=tempo3`
- INS TEMPO capacity: `http://statistici.insse.ro/tempoins/index.jsp?ind=TUR103E&lang=en&page=tempo3`
- Eurostat tourism nights: `https://ec.europa.eu/eurostat/databrowser/view/tour_occ_nin2m/default/table?lang=en`
- Eurostat tourism arrivals: `https://ec.europa.eu/eurostat/databrowser/view/tour_occ_arn2/default/table?lang=en`
- EEA Natura 2000: `https://www.eea.europa.eu/data-and-maps/data/natura-14/natura-2000-spatial-data`
- Romanian Natura 2000 GIS: `https://mmediu.ro/portal-gis/date-spatiale/natura-2000`
- CORINE Land Cover 2018: `https://land.copernicus.eu/en/products/corine-land-cover/clc2018`