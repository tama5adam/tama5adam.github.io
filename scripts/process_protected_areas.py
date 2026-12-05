"""Process raw EEA protected-area data into data/processed/protected_areas.csv (scaffold)."""

from scripts.config import RAW, PROCESSED


def process():
    """Planned: dissolve overlapping polygons, compute area/share per region, write CSV with method_note."""
    raise NotImplementedError("Phase 2: implement protected-area processing.")


if __name__ == "__main__":
    print("Scaffold only. No processing performed.")
