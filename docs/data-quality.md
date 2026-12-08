# Data quality rules

## Missing values
- Missing/unavailable values remain `null`. Never silently convert missing values to zero.
- Frontend must display unavailable values as "n/a" or an explicit unavailable state.

## GBIF observations
- Deduplicate by `gbif_id`; keep a count of removed duplicates.
- Records with invalid coordinates/dates are excluded and logged.
- Unmatched coordinates (cannot be assigned to a region/county) are logged, not dropped silently.
- GBIF observations represent recorded occurrences, not bird abundance, population size, or migration volume. Observer effort and reporting bias apply.

## Protected areas
- Dissolve overlapping protected-area polygons before area calculation to prevent double counting.
- Store `method_note` and `reference_year`.
- Protected-area coverage is a static snapshot unless a new version is imported; do not imply temporal change without versioned data.

## Tourism
- Monthly and annual totals must be reconciled where comparable; discrepancies are flagged in validation reports.
- Units and indicator definitions must be preserved (arrivals vs overnight stays vs capacity).
- Annual arrivals (`tour_occ_arn2`) are validated by region/year/residence coverage, duplicate checks, missing-value reporting, and domestic + foreign = total reconciliation.
- Annual average length of stay is calculated only as annual overnight stays / annual TOTAL arrivals for the same region/year; never from monthly nights divided by annual arrivals.
- National aggregate (`RO`) is stored separately and is never added to NUTS2 totals.

## Aggregation
- Sums: arrivals, overnight stays, observations, species counts (as defined).
- Rates/shares: compute from numerators/denominators (e.g. occupancy, protected share), not by averaging percentages.
- Population-weighted means only where documented and denominators unavailable; flag the method.

## Provenance and traceability
- Every processed value must be traceable to source dataset, reference period, and raw download manifest.
- Calculated indicators carry `calculation_version`.

## Mock vs real
- Mock data is labeled MOCK DATA and never presented as real statistics.
- Real mode must never silently fall back to mock data.
