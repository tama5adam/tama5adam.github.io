# Eurostat tourism — overnight stays (REAL data)

## Status
- **Data type:** REAL Eurostat data (not simulated/mock).
- **Scope of this dataset:** Overnight stays (nights spent) only. Tourist arrivals are **not** included in this download.
- **Dashboard status:** Downloaded for pipeline use; the production dashboard is **not** switched to real data by this task.

## Dataset
- **Dataset code:** `tour_occ_nin2m`
- **Title:** Nights spent at tourist accommodation establishments - monthly data (NUTS 2)
- **Source:** Eurostat (Statistics API)
- **Unit:** `NR` (Number of nights)
- **Accommodation scope (nace_r2):** `I551-I553` (Hotels; holiday and other short-stay accommodation; camping grounds, recreational vehicle parks and trailer parks)
- **Residence:** `TOTAL`

## API
- **Endpoint:** `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/tour_occ_nin2m`
- **Format:** JSON-stat (`format=JSON`, `lang=EN`)
- **Request method:** HTTP GET via Python `requests`

### Dimension filters used
| Dimension | Value | Meaning |
|---|---|---|
| `freq` | `A` | Annual frequency dimension (monthly breakdown provided by `month`) |
| `c_resid` | `TOTAL` | Total country of residence |
| `nace_r2` | `I551-I553` | Accommodation establishments (I551-I553) |
| `unit` | `NR` | Number |
| `geo` | `RO11, RO12, RO21, RO22, RO31, RO32, RO41, RO42, RO` | 8 Romanian NUTS2 regions + national aggregate |
| `time` | `2022, 2023, 2024, 2025` | Years |
| `month` | `M01`–`M12` | Months |

## Geographic coverage
Romanian NUTS2 regions (all 8 available in dataset metadata):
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
- Months: January–December (M01–M12)
- Expected NUTS2 observations: 384 (8 regions × 4 years × 12 months)
- Expected national observations: 48 (1 × 4 × 12)

## Output files
- **Raw (JSON):** `data/raw/eurostat/tour_occ_nin2m_2022_2025.json`
  - Contains request metadata, raw JSON-stat payload, parsed regional/national records, and validation report.
- **Processed (CSV):** `data/processed/eurostat/tourism_nights_monthly.csv`
  - Contains NUTS2 and national rows, clearly identified by `geo_level` (`nuts2` / `national`) and `region_code`.
- **Validation report:** `data/processed/eurostat/tourism_nights_monthly.validation.json`

### Processed CSV columns
`region_code, region_name, geo_level, year, month, month_num, overnight_stays, unit, source, dataset, extraction_date`

Required columns present: `region_code, region_name, year, month, overnight_stays, unit, source, dataset, extraction_date` (plus `geo_level`/`month_num` for clarity).

## Download procedure (reproducible)
From repository root:

```bash
python3 -m pip install requests
python3 scripts/data/download_eurostat_tourism.py
```

The script is rerunnable. It downloads from the Eurostat API, parses JSON-stat using dimension IDs/sizes/indexes (no assumed ordering), validates, then writes raw + processed + validation outputs.

## Parsing / handling rules
- JSON-stat parsed using dimension metadata (`id`, `size`, `dimension.category.index/label`) and computed multipliers; observation ordering is not assumed.
- Missing observation values are preserved as `null` (None) and **never converted to zero**.
- National aggregate (`RO`) is stored separately/clearly identified and must **not** be added to NUTS2 totals.
- No manual observation values are hardcoded.

## Validation checks (automatic)
- 384 expected NUTS2 region/year/month combinations present.
- 48 expected national combinations present.
- No duplicate region/year/month combinations.
- All 8 regions, 4 years, 12 months represented.
- Missing observations reported (count + keys).
- Regional-vs-national reconciliation reported (monthly and annual). Differences are reported, not force-reconciled.

## Known limitations / notes
- This is overnight stays only (`tour_occ_nin2m`); arrivals require a different Eurostat dataset and are not included.
- Eurostat values may be revised by the source; `extraction_date` records when data was retrieved.
- Some Eurostat datasets can contain missing/flagged values; this script preserves missing as null. (The 2022–2025 RO NUTS2/national extraction validated with no missing values.)
- National-vs-regional sums should be compared; they may differ in other extracts/datasets. In this extraction they match exactly (diff = 0 for 2022–2025).
- Real data must not be mixed with mock/simulated observations in the dashboard.
