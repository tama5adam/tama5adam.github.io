# Data Availability — ECOINTELLIGENCE Romania

Audit of dashboard indicators, geographic levels, frequencies, and real/mock availability.
Audit only — no application code or datasets modified.

## 1. Data sources and geographic architecture

| Source | Geographic levels | Frequency | Years |
|--------|-------------------|-----------|-------|
| Eurostat `tour_occ_arn2` (arrivals) | NUTS2 + national (RO) | Annual | 2022–2025 |
| Eurostat `tour_occ_nin2m` (overnight stays) | NUTS2 + national (RO) | Monthly | 2022–2025 |
| GBIF bird occurrence records | NUTS2 + national (derived) | Annual (species counts) | 2022–2025 |
| Protected area share | NUTS2 + national (mock only) | Annual | 2022–2025 |
| Population (CONFIG.COUNTIES) | County (static constants) | Static | — |
| INS TEMPO tourism (county) | County + NUTS2 + national | Monthly | 2022–2025 (in progress, wip/ins-tempo branch) |

County-level boundaries exist in `data/boundaries/romania-counties.geojson` (42 polygons).
No county-level real tourism data is currently integrated; county tourism is mock-only.
Hand-drawn NUTS2 boundaries (`romania-nuts2.geojson`) are suspect — likely drop the Danube Delta and misassign near borders. GBIF bird counts based on these boundaries should not be built upon.

## 2. Indicator availability

| # | Indicator | Source | Geo levels | Frequency | Real mode | Mock mode | County-level status |
|---|-----------|--------|------------|-----------|-----------|-----------|---------------------|
| 1 | Biodiversity Index (BBI) | GBIF occurrence records | NUTS2, national | Annual (derived) | ✅ Real | ✅ Simulated | ❌ Unavailable (null) — no county occurrence records |
| 2 | Protected Area Share | Mock only | NUTS2, national | Annual | ❌ "n/a" in real mode | ✅ Simulated | ⚠️ County population-weighted (mock) |
| 3 | Tourist Arrivals | Eurostat `tour_occ_arn2` | NUTS2, national | Annual | ✅ Real | ✅ Simulated | ❌ Unavailable (real); mock simulated |
| 4 | Overnight Stays | Eurostat `tour_occ_nin2m` | NUTS2, national | Monthly (aggregated annual) | ✅ Real | ✅ Simulated | ❌ Unavailable (real); mock simulated |
| 5 | Accommodation Capacity | — | — | — | ❌ Unavailable | ❌ Unavailable | ❌ Not calculated (no source) |
| 6 | Tourism Growth % | Derived from arrivals | NUTS2, national | Annual (YoY) | ✅ Real (derived) | ✅ Simulated | ❌ Unavailable (real) |
| 7 | Tourism Intensity | Derived (arrivals / population) | NUTS2, national | Annual | ✅ Real (derived) | ✅ Simulated | ❌ Unavailable (real) |
| 8 | Total Bird Species | GBIF occurrence records | NUTS2, national | Annual | ✅ Real | ✅ Simulated | ❌ Unavailable (null) |
| 9 | Bird Observations | GBIF occurrence records | NUTS2, national | Annual | ✅ Real | ✅ Simulated | ❌ Unavailable (null) |
| 10 | Species Richness | GBIF occurrence records | NUTS2, national | Annual | ✅ Real | ✅ Simulated | ❌ Unavailable (null) |
| 11 | Avg Length of Stay | Derived (overnight / arrivals) | NUTS2, national | Annual (derived) | ✅ Real (derived) | ✅ Simulated | ❌ Unavailable (real) |
| 12 | Population | CONFIG.COUNTIES constants | County, NUTS2, national | Static | ⚠️ Unverified placeholder constants | ⚠️ Unverified placeholder constants | ⚠️ Unverified placeholder constants |
| 13 | EIPI | — | — | — | ❌ Unavailable | ❌ Unavailable | ❌ Not calculated |
| 14 | Biodiversity Potential | — | — | — | ❌ Unavailable | ❌ Unavailable | ❌ Not calculated |
| 15 | Conservation Value | — | — | — | ❌ Unavailable | ❌ Unavailable | ❌ Not calculated |
| 16 | Tourism Opportunity | — | — | — | ❌ Unavailable | ❌ Unavailable | ❌ Not calculated |

## 3. County-level data status

- **Genuine county-level data:** Population only (unverified placeholder constants in `CONFIG.COUNTIES`).
- **Derived county-level data:** Protected Area Share (mock, county population-weighted); simulated bird richness (mock, labeled as modelled, not observations).
- **Unavailable at county level (real mode):** All tourism indicators, BBI, bird species/observations/richness, accommodation capacity, protected area share ("n/a").
- **INS TEMPO county tourism:** In progress (`wip/ins-tempo` branch). Raw responses for TUR104F and TUR104H downloaded (2022–2025). Parser fixed. Full download interrupted by server timeout. No processed county tourism file yet.

## 4. Coverage limitations

- Tourism: Eurostat regional sums reconcile exactly with national aggregates (diff = 0). No missing values in 2022–2025.
- GBIF: 433,836 total records; 420,285 assigned to NUTS2 (96.88%); 13,538 unassigned. RO21 lowest coverage (17,824 records); RO22 highest (133,970). Years 2022–2025. GBIF counts based on hand-drawn NUTS2 boundaries — suspect for Danube Delta and border regions.
- Monthly overnight stays: all 12 months present per year per region; no gaps.
- Protected area share: no real source; mock only. In real mode, must be "n/a".
- Accommodation capacity: no source at all; indicator disabled (`mapAvailable: false`).

## 5. Geographic consistency issues

### Selection model (corrected)

There is **no** level selector and **no** "National" in the UI. Selection is:
- All counties
- Region (NUTS2)
- County

Per-indicator automatic resolution determines what level and value to show (county value → labelled parent-region value → "n/a").

### Charts/indicators that combine geographic levels

1. **Choropleth map** — renders data at the selected level. County level shows null for all real indicators except population. No cross-level mixing within a single map render.

2. **HorizontalBar** — renders national KPI alongside regional breakdowns in some views. National aggregate is separate from regional totals (never summed into regional totals).

3. **MultiLineChart / trend charts** — national trend line shown alongside regional trend lines. National is a separate aggregate, not a sum of displayed regions. Valid but visually comparable.

4. **Bird data (BBI, species, observations, richness)** — computed at NUTS2/national from GBIF records. County-level BBI returns null (correct, since no county records). Mock mode shows simulated county richness (labeled as modelled, not observations). **Do not build on these regional bird counts** — based on hand-drawn NUTS2 boundaries with suspected Danube Delta misassignment.

5. **Tourism intensity** — uses `population` from `CONFIG.COUNTIES` (static constants) at county level, but `totalArrivals` is NUTS2/national. At county level, tourism intensity would be null because arrivals are unavailable. No mixing within the calculation.

6. **Avg length of stay** — derived from overnight stays (monthly Eurostat) / arrivals (annual Eurostat). Both are NUTS2/national. No cross-level mixing.

### Valid combinations
- National KPIs displayed alongside regional breakdowns are valid as long as national is labeled as a separate aggregate (not a sum of the displayed subset).
- Regional sums reconcile exactly with national for tourism (verified, diff = 0).

### Problematic combinations
- None currently mix county + NUTS2 + national in the same chart series. However, county-level tourism indicators are entirely unavailable in real mode, creating an asymmetry where county maps show null for tourism while NUTS2 maps show real data.

## 6. National references (≈120 across codebase)

Grouped by purpose:

### User-facing geographical selection
- `assets/js/config.js`: `supportedLevels: ['national', 'nuts2']` on biodiversityIndex, totalBirdSpecies, birdObservations, speciesRichness, avgStayDuration — determines which levels are selectable in the UI. **To be removed from UI** per corrected design (no level selector, no "National").
- `assets/js/ui/Toolbar.js` / `KPIStrip.js`: level toggle (national / nuts2 / county). **To be removed.**
- `index.html`: level selector in toolbar. **To be removed.**

### Internal aggregation
- `assets/js/data/dataSource.js`: builds `nationalOut` object from national aggregate rows. National is kept separate from NUTS2 (never added to regional totals). **Must remain internally.**
- `assets/js/app.js`: national bird aggregation (union of species across all NUTS2 regions). **Must remain internally.**

### National KPIs
- `assets/js/charts/HorizontalBar.js`, `PieChart.js`, `MultiLineChart.js`: read `data.national[year]` for KPI display and trend lines.
- `assets/js/charts/KPIStrip.js`: national KPI strip. **KPIStrip path needs fixing** (see correction 5).

### Normalization and calculations
- `tourismIntensity`: uses population constants (county) but arrivals (NUTS2) — no cross-level math within one calculation.
- `tourismGrowth`: YoY change on national or NUTS2 arrivals. Consistent level.

### Data validation
- `data/processed/eurostat/*.validation.json`: national aggregate compared against sum of NUTS2 regions (diff = 0).

### Fallback logic
- `assets/js/data/dataSource.js`: `loadInsseCountyTourism()` added for county tourism recognition (INS TEMPO). Currently returns empty/unavailable because no processed file exists.
- Real mode never falls back to mock for unavailable indicators (explicit policy). Protected-area share in real mode must be "n/a", not carried from mock.

### Recommendations
- **Keep internally:** national aggregation, validation, KPI calculations.
- **Remove from UI:** level selector, "National" option, county-level tourism indicators until INS TEMPO data is integrated, county-level bird indicators (remain null).
- **Do not remove:** national references in data validation and internal aggregation.

## 7. What supports county-first architecture

- 42 county definitions in `CONFIG.COUNTIES` with NUTS2 mapping and population.
- County boundaries in `data/boundaries/romania-counties.geojson`.
- `normalizeGeoLevel()` in dataSource.js handles county level.
- `REAL_INSSE_COUNTY_CSV` path and `loadInsseCountyTourism()` adapter added (INS TEMPO, on wip/ins-tempo branch).
- Mock mode generates county-level simulated data for population and protected area share.
- Choropleth map accepts county level (renders null for unavailable indicators).

## 8. What needs additional data

- County-level real tourism (INS TEMPO): partially downloaded, parser fixed, full download interrupted. Needs successful run.
- County-level bird observations: no GBIF county assignment pipeline. GBIF records have coordinates; county assignment script exists but is separate from dashboard data.
- Protected area share: no real source. Needs EEA Natura 2000 county-level data. In real mode, must be "n/a".
- Accommodation capacity: no source at all.

## 9. Calculations needing methodological correction

- `avgStayDuration`: derived from annual overnight stays / annual arrivals. Both are real Eurostat aggregates. Valid but should document that monthly overnight stays are annualized.
- `tourismIntensity`: uses static population constants (unverified placeholders, not updated from Census). Should use official population data.
- BBI: exploratory occurrence-based index, not abundance. Must remain labeled as exploratory.
- Species richness at county level: mock simulated values exist but are labeled as modelled, not observations. Must not be presented as real data.
- GBIF count mismatch: 13,551 vs 13,538 unassigned records — needs reconciliation.
- KPIStrip path needs fixing.

## 10. Charts needing geographical/statistical corrections

- County-level tourism maps currently show null in real mode (no data). Should show INS TEMPO data once integrated.
- County-level bird maps show null (correct — no observation records). Mock shows simulated richness (labeled).
- National KPIs are valid as separate aggregates but should be clearly labeled as national, not regional sums.
- Protected-area share must be removed from real-mode charts.

## 11. Changes necessary for county-first redesign

1. Complete INS TEMPO county tourism download and integration.
2. Add county-level protected area data (EEA Natura 2000) or keep "n/a" in real mode.
3. Add county-level bird observation pipeline (GBIF coordinate → county assignment → dashboard). Do not build on hand-drawn NUTS2 bird counts.
4. Update population constants from official Census data (currently unverified placeholders).
5. No level selector, no "National" in UI. Selection: All counties / region / county. Per-indicator automatic resolution: county value → labelled parent-region value → "n/a".
6. Ensure all county-level indicators are null (not fabricated) when real data is unavailable.
7. Document mock vs real availability per indicator in UI (already partially done via `unavailableReason`).

## 12. INS code verification

Confirmed via `git diff main`: no INS code exists on `real-data-implementation` outside `wip/ins-tempo`. The two INS files (`data/schemas/insse_tourism_monthly.schema.json`, `scripts/data/download_insse_tourism.py`) were removed from `real-data-implementation` and remain only on `wip/ins-tempo`.

## GBIF County Assignment — Proximity Rule (Approved)

Re-run with finest GISCO scale (01M). Final status counts:
- direct (point-in-polygon): 428,026
- assigned_by_proximity (<1 km): 4,301
- near_boundary (1–5 km, unassigned): 1,226
- offshore (>5 km, unassigned): 270
- Total records processed: 433,823 (13 records with no coordinates excluded)

Every record has exactly one status. Proximity rule applied: records within 1 km assigned to nearest county and flagged `assigned_by_proximity`; 1–5 km left unassigned with reason `near_boundary`; >5 km flagged `offshore`.
