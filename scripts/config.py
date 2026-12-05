"""Shared config for ECOINTELLIGENCE data pipeline (Phase 1 scaffold). No network calls."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
RAW = DATA / "raw"
PROCESSED = DATA / "processed"
FRONTEND = DATA / "frontend"
SCHEMAS = DATA / "schemas"

YEARS = [2022, 2023, 2024, 2025]
NUTS2 = ["RO11", "RO12", "RO21", "RO22", "RO31", "RO32", "RO41", "RO42"]

SOURCES = {
    "gbif": {"name": "GBIF", "note": "Aves occurrences, Romania, 2022-2025"},
    "eurostat": {"name": "Eurostat", "note": "Tourism/population datasets"},
    "eea": {"name": "EEA", "note": "Protected areas / Natura 2000"},
    "gisco": {"name": "GISCO", "note": "NUTS/county boundaries"},
}
