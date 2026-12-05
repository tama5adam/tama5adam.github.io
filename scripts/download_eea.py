"""Download EEA protected-area data (scaffold). DOES NOT perform network requests."""

from scripts.config import RAW

OUT_DIR = RAW / "eea"


def download(*, execute: bool = False):
    if not execute:
        raise RuntimeError("Download disabled in Phase 1 scaffold. Pass execute=True in a later phase.")
    raise NotImplementedError("Phase 2: implement EEA download with manifest.")


if __name__ == "__main__":
    print("Scaffold only. No download performed.")
