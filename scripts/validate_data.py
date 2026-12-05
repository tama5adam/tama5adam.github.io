"""Validate processed/frontend datasets against schemas and quality rules (scaffold)."""

from scripts.config import SCHEMAS, PROCESSED, FRONTEND


def validate():
    """Planned: validate JSON/CSV rows against schemas; check null rules, duplicates, reconciliation, provenance."""
    raise NotImplementedError("Phase 2: implement validation.")


if __name__ == "__main__":
    print("Scaffold only. No validation performed.")
