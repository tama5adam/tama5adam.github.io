# GBIF bird occurrence investigation — Romania (REAL data)

## Status
- **Data type:** REAL GBIF occurrence data (investigation only).
- **Scope:** Aves, Romania (`country=RO`), years 2022–2025, valid coordinates required for spatial checks.
- **Dashboard status:** Not integrated. No frontend or tourism data was modified.
- **Full dataset:** Not downloaded. Only occurrence-search counts, facets, and a 3,600-record sample were retrieved.
- **Investigation date:** 2026-12-06.

## API inspected
- **Occurrence search:** `https://api.gbif.org/v1/occurrence/search`
- **Occurrence download:** `https://api.gbif.org/v1/occurrence/download/request`
- **Documentation:** GBIF Occurrence API and API Downloads technical documentation.
- **Taxon:** Aves, GBIF backbone key `212` (class, accepted).
- **Search filters used:**
  - `country=RO`
  - `taxonKey=212`
  - `year=2022,2025` (GBIF interprets the comma as an inclusive range)
  - `hasCoordinate=true` for spatial samples
  - `limit=0` for counts/facets
  - `limit=300` for sampled records

## Total coverage
- **All bird occurrences, 2022–2025:** 433,836
- **With coordinates:** 433,823
- **Without coordinates:** 13
- **With geospatial issue flag:** 2
- **Without geospatial issue flag:** 433,834

### Records by year
| Year | Records |
|---|---:|
| 2022 | 48,607 |
| 2023 | 91,911 |
| 2024 | 128,898 |
| 2025 | 164,420 |
| **Total** | **433,836** |

### Records by month
| Month | Records |
|---|---:|
| January | 22,021 |
| February | 17,566 |
| March | 25,699 |
| April | 50,745 |
| May | 79,987 |
| June | 39,586 |
| July | 35,489 |
| August | 54,148 |
| September | 43,185 |
| October | 24,495 |
| November | 20,230 |
| December | 19,980 |

### Basis of record
| Basis | Records |
|---|---:|
| HUMAN_OBSERVATION | 433,128 |
| MACHINE_OBSERVATION | 707 |
| PRESERVED_SPECIMEN | 1 |

### Licence
| Licence | Records |
|---|---:|
| CC_BY_4_0 | 374,748 |
| CC_BY_NC_4_0 | 57,371 |
| CC0_1_0 | 1,717 |

### Top datasets
| Dataset | Records |
|---|---:|
| EOD – eBird Observation Dataset | 353,036 |
| iNaturalist Research-grade Observations | 39,898 |
| Observation.org, Nature data from around the World | 33,181 |
| Birda - Global Observation Dataset | 3,436 |
| NABU\|naturgucker | 2,290 |

### Top species
| Species | Records |
|---|---:|
| Pica pica | 11,603 |
| Parus major | 10,765 |
| Passer domesticus | 9,081 |
| Streptopelia decaocto | 8,960 |
| Corvus cornix | 8,629 |
| Anas platyrhynchos | 8,411 |
| Columba livia | 7,916 |
| Fringilla coelebs | 7,541 |
| Hirundo rustica | 7,123 |
| Corvus frugilegus | 6,868 |

- The species facet contains 394 distinct species keys.
- The top 100 species account for 357,712 records; the remaining records are spread across a long tail of lower-frequency species.

## Regional coverage
GBIF does not expose a NUTS2 facet. A 3,600-record sample was retrieved from the occurrence-search API and assigned to the eight Romanian NUTS2 regions using point-in-polygon checks against `data/boundaries/romania-nuts2.geojson`.

- **Assigned to a NUTS2 region:** 3,570 / 3,600 (99.2%)
- **Outside the NUTS2 polygons or unresolved:** 30 / 3,600 (0.8%)

### Sample coverage by NUTS2 and year
| NUTS2 region | 2022 | 2023 | 2024 | 2025 | Sample total | Share of assigned sample |
|---|---:|---:|---:|---:|---:|---:|
| RO11 Nord-Vest | 60 | 255 | 131 | 171 | 617 | 17.3% |
| RO12 Centru | 287 | 168 | 532 | 386 | 1,373 | 38.5% |
| RO21 Nord-Est | 10 | 60 | 9 | 32 | 111 | 3.1% |
| RO22 Sud-Est | 176 | 109 | 37 | 59 | 381 | 10.7% |
| RO31 Sud-Muntenia | 173 | 131 | 50 | 125 | 479 | 13.4% |
| RO32 București-Ilfov | 106 | 144 | 119 | 97 | 466 | 13.1% |
| RO41 Sud-Vest Oltenia | 2 | 5 | 5 | 8 | 20 | 0.6% |
| RO42 Vest | 69 | 25 | 16 | 13 | 123 | 3.4% |
| Unassigned/outside | 17 | 3 | 1 | 9 | 30 | 0.8% |
| **Total** | **900** | **900** | **900** | **900** | **3,600** | **100%** |

This table is sample-based, not a full census. It is sufficient to demonstrate that NUTS2 assignment is technically feasible, but not sufficient to claim exact regional totals.

## Coordinate quality
From the 3,600-record coordinate sample:
- **Coordinate uncertainty available:** 1,105 / 3,600 (30.7%)
- **Median uncertainty:** 98 m
- **Mean uncertainty:** 3,580.6 m
- **Maximum uncertainty:** 57,298 m
- **Uncertainty > 1 km:** 235 records
- **Uncertainty > 10 km:** 129 records

Most sampled records have coordinates, but uncertainty is frequently missing. The records with large uncertainty must not be treated as precise point locations.

## Data-quality flags
- Only 2 of 433,836 records carry `hasGeospatialIssue=true`.
- The sample did not include flagged records because it queried `hasCoordinate=true` without explicitly excluding issues.
- Missing coordinates and missing uncertainty are preserved as missing; they must not be converted to zero.
- Original GBIF identifiers (`key`, `datasetKey`, `speciesKey`) and provenance fields must be retained in any future download.

## NUTS2 assignability
- The existing NUTS2 GeoJSON contains the correct eight `NUTS_ID` codes: RO11, RO12, RO21, RO22, RO31, RO32, RO41, RO42.
- Point-in-polygon assignment worked for 99.2% of the coordinate sample.
- The 0.8% unassigned records are likely outside the simplified boundary polygons, in border/coastal areas, or affected by coordinate uncertainty.
- A production assignment should retain an `assigned_nuts2` field plus an `assignment_method` and `assignment_confidence` field rather than silently dropping unassigned records.

## Sampling-effort bias
- Record counts rise sharply from 48,607 in 2022 to 164,420 in 2025.
- May is the strongest month (79,987), consistent with spring migration and breeding-season recording effort.
- eBird alone contributes 353,036 records (81.4%), so the dataset is dominated by one citizen-science platform.
- The sample shows strong regional imbalance: RO12 Centru accounts for 38.5% of assigned sampled records, while RO41 Sud-Vest Oltenia accounts for 0.6%.
- These patterns reflect observer effort, platform popularity, accessibility, and seasonal recording behaviour. They are not measures of bird abundance or population size.

## Bulk-download requirements
The full dataset exceeds the occurrence-search paging limit of 100,000 records. A future full download would require the asynchronous GBIF download API:
- A registered GBIF.org account.
- HTTP authentication with username and password.
- A notification email address.
- A predicate filter for `country=RO`, `taxonKey=212`, and `year=2022`–`2025`.
- A download format such as `DWCA` or `SIMPLE_CSV`.
- Asynchronous polling until the download status is `SUCCEEDED`.
- Compliance with GBIF download complexity and incomplete-download limits.

No bulk download was requested during this investigation.

## Recommendation
**Conditionally suitable for the dashboard as a recorded-occurrence and seasonality layer, not as an abundance or population dataset.**

The data are sufficient for:
- Showing where bird observations have been recorded.
- Comparing broad seasonal patterns.
- Displaying species richness and recording effort by NUTS2 region and year.

The data are not sufficient for:
- Claiming actual bird populations.
- Treating occurrence counts as abundance.
- Making unbiased NUTS2 comparisons without normalising for observer effort.
- Precise spatial analysis for records with missing or very large coordinate uncertainty.

If implemented later, the dashboard should label the layer as “recorded GBIF occurrences”, preserve GBIF identifiers and provenance, retain missing values as missing, and include an explicit sampling-effort caveat.

## Coverage sufficiency conclusion
Coverage is **sufficient for meaningful exploratory NUTS2 comparisons of recorded bird occurrences and broad seasonal patterns**, with strong caveats about sampling effort, platform dominance, and coordinate uncertainty. It is **not sufficient for population, abundance, or unbiased regional comparison**.