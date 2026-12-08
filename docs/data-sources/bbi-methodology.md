# Exploratory Bird Biodiversity Index (BBI) — Real GBIF Methodology

## Purpose

The real-mode BBI is an **occurrence-based exploratory diversity indicator**. It summarises how many bird species were recorded in a Romanian NUTS2 region or nationally in a year, and how evenly occurrence records are distributed across those species.

It is **not** a definitive ecosystem-health index, a population estimate, or a measure of bird abundance. GBIF occurrence records are presence records and are strongly affected by recording effort, survey coverage, and data-publisher behaviour.

## Formula

For a region and year with valid occurrence data:

```
BBI = (0.70 × R_norm + 0.30 × H_norm) × 100
```

Where:

```
R = observed species richness
    = number of species with at least one occurrence record

p_i = occurrence records for species i / total occurrence records

H = -Σ(p_i × ln(p_i))

R_norm = R / R_reference
H_norm = H / ln(R_reference)
```

`R_reference` is the **maximum observed species richness across all evaluated region-years in the processed GBIF dataset, including the national aggregate**. For the current 2022–2025 dataset this is **434 species** (Romania national, 2025).

The previous simulated reference of 8 species is not retained for real mode. It was specific to the eight-species simulated dataset and would make real R_norm exceed 1 by a wide margin. A data-driven reference keeps the index bounded and comparable within this dataset.

## Interpretation

- Higher BBI means more recorded species and a more even distribution of occurrence records.
- BBI is bounded to 0–100 for this dataset because the reference is the observed maximum.
- BBI should be read alongside observation effort, dataset counts, coordinate coverage, and NUTS2 assignment quality.
- Differences between regions may reflect survey effort rather than true biodiversity differences.
- The index must not be described as bird abundance, population health, or a definitive conservation ranking.

## Missing and zero-data handling

- County-level BBI is not calculated because county bird observation records are unavailable.
- BBI is `null` when total occurrence records are zero, fewer than two species are recorded, Shannon diversity cannot be calculated, or the reference richness is invalid.
- Missing region/month values remain missing and are not converted to zero.
- Blank-month GBIF records are retained in annual totals but are not assigned to a calendar month.
- Real BBI is calculated only from real GBIF data. Simulated BBI remains in mock mode and is never mixed with real observations.

## Limitations

1. **Occurrence records are not abundance.** A species with many records may simply be more frequently reported.
2. **Recording-effort bias.** Regions with more datasets, observers, or infrastructure can have higher richness and more even records.
3. **Reference dependence.** The data-driven reference is the observed maximum in this dataset, not a regional species pool or carrying capacity. Adding data can change the reference and therefore the index.
4. **Spatial assignment uncertainty.** Some records are unassigned or have coarse coordinates; analytical totals use valid assigned records only.
5. **Temporal comparability.** Changes in data publication and survey effort across 2022–2025 can affect the index independently of ecological change.
6. **Not a policy-grade indicator.** Use for exploration and communication, not as a sole basis for conservation or investment decisions.

## Mock mode

Mock mode continues to use the existing simulated eight-species BBI (`S_max = 8`) and its existing data. The real-mode reference and calculation are separate and do not alter mock outputs.