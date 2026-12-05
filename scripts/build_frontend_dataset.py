"""Build frontend-ready JSON from data/processed only (scaffold)."""

from scripts.config import PROCESSED, FRONTEND


def build(*, source_label: str = "real"):
    """Planned: read processed CSVs and emit data/frontend/<source_label>/dashboard.json + birds.json."""
    raise NotImplementedError("Phase 2: implement frontend dataset build.")


if __name__ == "__main__":
    print("Scaffold only. Reads would come from data/processed only.")
