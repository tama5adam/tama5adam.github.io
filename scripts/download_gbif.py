"""Download GBIF bird occurrence data (scaffold). DOES NOT perform network requests."""

from scripts.config import RAW

OUT_DIR = RAW / "gbif"


def build_query():
    """Return GBIF occurrence query parameters for Romania Aves 2022-2025."""
    return {
        "country": "RO",
        "taxonKey": 212,  # Aves
        "year": "2022,2025",
        "hasCoordinate": True,
    }


def download(*, execute: bool = False):
    """Planned: request GBIF download, save raw response + provenance manifest."""
    if not execute:
        raise RuntimeError("Download disabled in Phase 1 scaffold. Pass execute=True in a later phase.")
    raise NotImplementedError("Phase 2: implement GBIF download with manifest.")


if __name__ == "__main__":
    print("Scaffold only. No download performed.")
