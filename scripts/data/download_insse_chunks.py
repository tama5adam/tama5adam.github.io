#!/usr/bin/env python3
"""Chunked INS TEMPO downloader — one table × one year per request."""

import argparse, csv, json, os, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "ins"
YEARS = [2022, 2023, 2024, 2025]
TABLES = ["TUR104F", "TUR104H", "TUR105G", "TUR105H", "TUR103E"]
BASE = os.environ.get("TEMPO_BASE_URL", "http://statistici.insse.ro:8077/tempo-ins/")
TIMEOUT = 120
BACKOFF = [5, 15, 45, 120]

sys.path.insert(0, str(ROOT / "scripts" / "data"))
from download_insse_tourism import fetch_metadata, build_query

def post_pivot(payload):
    url = f"{BASE}pivot"
    data = json.dumps(payload).encode()
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
    last = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                text = r.read().decode("utf-8", errors="replace")
            if not text.strip():
                last = Exception("empty body")
                time.sleep(BACKOFF[min(attempt, len(BACKOFF)-1)])
                continue
            return text
        except Exception as e:
            last = e
            if attempt < 3:
                time.sleep(BACKOFF[min(attempt, len(BACKOFF)-1)])
    raise last

def chunk_path(table, year):
    d = RAW / table
    d.mkdir(parents=True, exist_ok=True)
    return d / f"{year}.csv"

def main():
    only = None
    if len(sys.argv) > 1:
        only = sys.argv[1]
    tables = [only] if only else TABLES
    total_chunks = len(tables) * len(YEARS)
    done = 0
    for table in tables:
        meta = fetch_metadata(table)
        for year in YEARS:
            p = chunk_path(table, year)
            if p.exists():
                done += 1
                print(f"{done}/{total_chunks} skip {table} {year} (exists)")
                time.sleep(0.5)
                continue
            try:
                enc, month_ids = build_query(table, meta, year)
                payload = {
                    "encQuery": enc,
                    "language": "ro",
                    "matCode": table,
                    "matMaxDim": meta["details"]["matMaxDim"],
                    "matRegJ": meta["details"]["matRegJ"],
                    "matUMSpec": meta["details"]["matUMSpec"],
                }
                t0 = time.time()
                text = post_pivot(payload)
                dt = time.time() - t0
                p.write_text(text, encoding="utf-8")
                done += 1
                print(f"{done}/{total_chunks} OK {table} {year} ({len(text)} bytes, {dt:.1f}s)")
            except Exception as e:
                done += 1
                print(f"{done}/{total_chunks} FAIL {table} {year}: {e}")
            time.sleep(2)

if __name__ == "__main__":
    main()
