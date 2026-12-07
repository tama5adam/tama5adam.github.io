import json
import os
import time
from pathlib import Path

import requests

API = "https://api.gbif.org/v1"
OUT = Path("data/raw/gbif")
OUT.mkdir(parents=True, exist_ok=True)


def env(name):
    value = os.environ.get(name)
    if not value:
        raise SystemExit(f"Missing environment variable: {name}")
    return value


def main():
    user = env("GBIF_USER")
    password = env("GBIF_PASSWORD")
    email = env("GBIF_EMAIL")

    body = {
        "sendNotification": True,
        "notificationAddresses": [email],
        "format": "SIMPLE_CSV",
        "predicate": {
            "type": "and",
            "predicates": [
                {"type": "equals", "key": "COUNTRY", "value": "RO"},
                {"type": "equals", "key": "TAXON_KEY", "value": "212"},
                {"type": "in", "key": "YEAR", "values": ["2022", "2023", "2024", "2025"]},
            ],
        },
    }

    response = requests.post(
        f"{API}/occurrence/download/request",
        json=body,
        auth=(user, password),
        timeout=120,
    )
    response.raise_for_status()
    try:
        created = response.json()
        key = created["key"]
    except ValueError:
        key = response.text.strip()
        created = {"key": key}
    print(f"Download requested: {key}")

    metadata_path = OUT / f"{key}.metadata.json"
    metadata_path.write_text(json.dumps(created, indent=2, default=str))

    while True:
        status = requests.get(f"{API}/occurrence/download/{key}", timeout=120).json()
        state = status.get("status")
        print(f"Status: {state}")
        if state == "SUCCEEDED":
            break
        if state in {"FAILED", "KILLED"}:
            raise SystemExit(f"Download failed: {status}")
        time.sleep(15)

    zip_path = OUT / f"{key}.zip"
    with requests.get(f"{API}/occurrence/download/request/{key}.zip", stream=True, timeout=300) as r:
        r.raise_for_status()
        with zip_path.open("wb") as fh:
            for chunk in r.iter_content(chunk_size=1024 * 1024):
                fh.write(chunk)

    final = requests.get(f"{API}/occurrence/download/{key}", timeout=120).json()
    metadata_path.write_text(json.dumps(final, indent=2, default=str))
    print(f"Saved: {zip_path}")
    print(f"DOI: {final.get('doi')}")
    print(f"Records: {final.get('totalRecords')}")


if __name__ == "__main__":
    main()