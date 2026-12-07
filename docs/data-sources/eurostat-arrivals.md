# Eurostat tourism — annual arrivals (REAL data)

## Status
- **Data type:** REAL Eurostat data (not simulated/mock).
- **Scope of this dataset:** Annual tourist arrivals (number), including accommodation-type breakdown.
- **Dashboard status:** Integrated into real mode for the Tourism page and tourism KPIs.

## Dataset
- **Dataset code:** `tour_occ_arn2`
- **Title:** Arrivals at tourist accommodation establishments by NUTS 2 region
- **Source:** Eurostat (Statistics API)
- **Unit:** `NR` (Number of arrivals)
- **Accommodation scope (nace_r2):** `I551` (hotels), `I552` (holiday/short-stay), `I553` (camping/RV parks), and `I551-I553` combined total (kept separate)
- **Frequency:** `A` (Annual)

## API
- **Endpoint:** `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/tour_occ_arn2`
- **Format:** JSON-stat (`format=JSON`, `lang=EN`)
- **Request method:** HTTP GET via Python `requests`

### Dimension filters used (verified from dataset metadata)
| Dimension | Value | Meaning |
|---|---|---|
| `freq` | `A` | Annual |
| `c_resid` | `TOTAL`, `DOM`, `FOR` | Total, domestic country, foreign country |
| `unit` | `NR` | Number (percentage-change `PCH_PRE` excluded) |
| `nace_r2` | `I551-I553` | All tourist accommodation establishments |
| `geo` | `RO11, RO12, RO21, RO22, RO31, RO32, RO41, RO42, RO` | 8 Romanian NUTS2 regions + national aggregate |
| `time` | `2022, 2023, 2024, 2025` | Years |

## Geographic coverage
Romanian NUTS2 regions:
- RO11 Nord-Vest
- RO12 Centru
- RO21 Nord-Est
- RO22 Sud-Est
- RO31 Sud-Muntenia
- RO32 București-Ilfov
- RO41 Sud-Vest Oltenia
- RO42 Vest

National aggregate downloaded separately for validation:
- RO Romania

## Period
- Years: 2022–2025
- Expected NUTS2 observations: 96 (8 regions × 4 years × 3 residences)
- Expected national observations: 12 (1 × 4 years × 3 residences)

## Output files
- **Raw (JSON):** `data/raw/eurostat/tour_occ_arn2_2022_2025.json`
  - Contains request metadata, raw JSON-stat payload, parsed records, and validation report.
- **Processed (CSV):** `data/processed/eurostat/tourism_arrivals_annual.csv`
  - Contains NUTS2 and national rows, clearly identified by `geo_level` (`nuts2` / `national`) and `residence`.
- **Validation report:** `data/processed/eurostat/tourism_arrivals_annual.validation.json`
- **Accommodation-type processed CSV:** `data/processed/eurostat/tourism_arrivals_by_accommodation.csv`
- **Accommodation-type validation report:** `data/processed/eurostat/tourism_arrivals_by_accommodation.validation.json`

### Processed CSV columns
`region_code, geo_level, year, residence, arrivals, unit, source, data_status`

Rows are written for `TOTAL`, `DOM`, and `FOR` separately. `data_status` is `ok` or `missing`.

### Accommodation-type CSV columns
`region_code, geo_level, year, residence, accommodation_type, arrivals, unit, source, data_status`

`accommodation_type` is one of `I551`, `I552`, `I553`, or `I551-I553` (combined, kept separate).

## Download procedure (reproducible)
From repository root:

```bash
python3 -m pip install requests
python3 scripts/data/download_eurostat_arrivals.py
python3 scripts/data/download_eurostat_arrivals_by_accommodation.py
```

The script is rerunnable. It downloads from the Eurostat API, parses JSON-stat using dimension IDs/sizes/indexes (no assumed ordering), validates, then writes raw + processed + validation outputs.

## Parsing / handling rules
- JSON-stat parsed using dimension metadata (`id`, `size`, `dimension.category.index/label`) and computed multipliers; observation ordering is not assumed.
- Missing observation values are preserved as `null` and marked `data_status=missing`; never converted to zero.
- Percentage-change observations (`PCH_PRE`) are not downloaded or stored as primary records.
- National aggregate (`RO`) is stored separately/clearly identified and must not be added to NUTS2 totals.
- No manual observation values are hardcoded.

## Validation checks (automatic)
- 96 expected NUTS2 region/year/residence combinations present.
- 12 expected national combinations present.
- No duplicate region/year/residence combinations.
- All 8 regions, 4 years, and 3 residences represented.
- Missing observations reported (count + keys).
- Domestic + foreign = total reconciliation for every region/year where all three exist.
- Regional-vs-national reconciliation reported by year and residence. Differences are reported, not force-reconciled.
- Accommodation-type checks: 384 NUTS2 + 48 national region/year/residence/accommodation combinations; no duplicates; no missing values; domestic + foreign = total per accommodation type; combined `I551-I553` matches the existing arrivals dataset exactly.
- Individual `I551`/`I552`/`I553` categories are never added together to reconstruct the combined category.
- Excel extract comparison: not performed because no supplied Eurostat Excel extract was found in the repository.

## Integration with overnight stays
- Monthly overnight stays from `tour_occ_nin2m` are aggregated to annual totals per NUTS2 region/year in the frontend real-data adapter.
- Annual average length of stay = annual overnight stays / annual TOTAL arrivals.
- Calculated only when both values are available for the same region/year and accommodation/residence coverage is compatible (TOTAL vs TOTAL).
- The dashboard uses TOTAL arrivals and TOTAL overnight stays for the first version.

## Known limitations / notes
- This is annual arrivals only; monthly arrivals are not included.
- Eurostat values may be revised by the source; `extraction_date` records when data was retrieved.
- Some Eurostat datasets can contain missing/flagged values; this script preserves missing as null. The 2022–2025 RO NUTS2/national extraction validated with no missing values.
- National-vs-regional sums should be compared; they may differ in other extracts/datasets. In this extraction they match exactly (diff = 0 for 2022–2025).
- Real data must not be mixed with mock/simulated observations in the dashboard.