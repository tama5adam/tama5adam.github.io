"""Process raw GBIF data into data/processed/bird_observations.csv (scaffold)."""

from scripts.config import RAW, PROCESSED


def process():
    """Planned: read RAW/gbif, dedupe by gbif_id, validate coords/dates, spatial-join to NUTS2/county, write CSV."""
    raise NotImplementedError("Phase 2: implement GBIF processing.")


if __name__ == "__main__":
    print("Scaffold only. No processing performed.")
