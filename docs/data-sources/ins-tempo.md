# INS TEMPO County Tourism Data

## Tables
- TUR104F: Arrivals by accommodation type and tourist type (total/domestic/foreign), county × month
- TUR104H: Arrivals by establishment type, county × month
- TUR105G: Overnight stays by tourist type (total/domestic/foreign), county × month
- TUR105H: Overnight stays by establishment type, county × month
- TUR103E: Accommodation capacity in function (beds-days), county × month

## Difference between TUR104F and TUR104H
TUR104F breaks down arrivals by tourist type (total/domestic/foreign) AND accommodation type. TUR104H breaks down arrivals by establishment type (hotels, hostels, etc.) at county level. TUR104F is the headline arrivals series (total/domestic/foreign split). No double counting — they are different dimensional cuts of the same underlying survey.

## Scope
- Monthly data, 2022-2025, 42 counties (41 counties + Bucharest)
- Source: INS TEMPO (statistici.insse.ro:8077)
- Monthly coverage limited to establishments with 10+ bed-places (per TEMPO metadata observations field)
- Confidential/missing values preserved as null (never zero)

## Validation
- 42 counties × 48 months = 2,016 combinations, 0 missing
- domestic + foreign = total: 0 differences across all county-months
- Nulls: 6 (arrivals_foreign: 3 in TR; overnight_stays_foreign: 3 in TR), all "missing" status
- National occupancy (nights/bed-days): 2022=29.4%, 2023=30.7%, 2024=30.9%, 2025=29.8%

## Reconciliation with Eurostat
INS county sums per NUTS 2 region vs Eurostat tour_occ_nin2m monthly nights and tour_occ_arn2 annual arrivals. Scope difference: INS covers establishments with 10+ bed-places; Eurostat coverage may differ. Not expected to match exactly.

## Extraction
- Date: 2026-12-07
- Chunk manifest: data/raw/ins/<table>/<year>.csv (20 files, all successful)
- Failed chunks: none

## Merge status
Merged into real-data-implementation locally (commit 9cbb6e9).
