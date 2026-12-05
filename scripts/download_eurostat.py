"""Download Eurostat tourism datasets (scaffold). DOES NOT perform network requests."""

from scripts.config import RAW

OUT_DIR = RAW / "eurostat"
DATASETS = ["tour_occ_nim", "tour_occ_arm", "tour_cap_nuts2", "demo_r_d2jan"]


def download(*, execute: bool = False):
    if not execute:
        raise RuntimeError("Download disabled in Phase 1 scaffold. Pass execute=True in a later phase.")
    raise NotImplementedError("Phase 2: implement Eurostat download with manifest.")


if __name__ == "__main__":
    print("Scaffold only. No download performed.")
