"""Process raw Eurostat tourism data into processed monthly/annual CSVs (scaffold)."""

from scripts.config import RAW, PROCESSED


def process_monthly():
    """Planned: normalize Eurostat monthly arrivals/overnight stays to tourism_monthly schema."""
    raise NotImplementedError("Phase 2: implement monthly tourism processing.")


def process_annual():
    """Planned: normalize annual arrivals/overnight stays/capacity/population to tourism_annual schema."""
    raise NotImplementedError("Phase 2: implement annual tourism processing.")


if __name__ == "__main__":
    print("Scaffold only. No processing performed.")
