"""Build data/processed/regional_indicators.csv from processed inputs (scaffold)."""

from scripts.config import PROCESSED


def build():
    """Planned: join bird/tourism/protected/population by region_code+year; compute tourism_intensity/biodiversity_index."""
    raise NotImplementedError("Phase 2: implement regional indicator build.")


if __name__ == "__main__":
    print("Scaffold only. No build performed.")
