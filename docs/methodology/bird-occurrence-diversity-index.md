# Bird Occurrence Diversity Index (BODI)

## Method

BODI = (0.70 × R_norm + 0.30 × H_norm) × 100

- R = observed species richness (number of species with ≥1 occurrence record)
- H = Shannon diversity = -Σ(p_i × ln(p_i)), where p_i = records for species i / total records
- R_norm = R / R_reference
- H_norm = H / ln(R_reference)
- R_reference = maximum observed species richness among the **compared units only** (NUTS2 regions or counties being compared). The national aggregate is never used as a reference.

## Minimum records rule

A unit must have at least 30 occurrence records to be scored. Units below this threshold are flagged as "insufficient data" (BODI = null).

## Limitations

- GBIF occurrence records are not abundance measurements.
- Recording effort and survey coverage vary by region and year.
- The data-driven reference is the observed maximum among compared units, not a species pool or carrying capacity.
- Not a definitive ecosystem-health or conservation-ranking index.
- Regional bird counts are based on hand-drawn NUTS2 boundaries (suspect for Danube Delta and border regions). Do not build decisions on them until replaced with GISCO boundaries.
