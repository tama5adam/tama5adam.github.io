import csv
import json
import re
import time
from collections import Counter
from pathlib import Path

import requests

ROOT = Path(".")
OUT = ROOT / "assets/data/bird-images.json"
IMG = ROOT / "assets/img/birds"
IMG.mkdir(parents=True, exist_ok=True)
OUT.parent.mkdir(parents=True, exist_ok=True)
HEADERS = {"User-Agent": "EcoIntelligenceDashboard/1.0 (educational project)"}


def clean_name(value):
    value = re.sub(r"\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?,?\s+\d{4}.*$", "", value or "")
    value = re.sub(r"\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\s+\d{4}.*$", "", value)
    return value.strip()


def slug(value):
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def common_name(scientific):
    try:
        match = requests.get("https://api.gbif.org/v1/species/match", params={"name": scientific}, headers=HEADERS, timeout=60).json()
        key = match.get("usageKey")
        if not key:
            return scientific
        names = requests.get(f"https://api.gbif.org/v1/species/{key}/vernacularNames", params={"limit": 100}, headers=HEADERS, timeout=60).json()
        counts = Counter()
        for n in names.get("results", []):
            if str(n.get("language", "")).lower() in {"en", "eng"} and n.get("vernacularName"):
                name = n["vernacularName"].strip()
                if len(name) > 3 and not name.isupper() and "(" not in name:
                    counts[name] += 1
        if counts:
            return sorted(counts.items(), key=lambda kv: (-kv[1], len(kv[0]), kv[0]))[0][0]
        for n in names.get("results", []):
            if str(n.get("language", "")).lower() in {"en", "eng"} and n.get("vernacularName"):
                return n["vernacularName"]
    except Exception:
        pass
    return scientific


def image_for(scientific):
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": f"filetype:bitmap {scientific}",
        "gsrnamespace": 6,
        "gsrlimit": 12,
        "prop": "imageinfo",
        "iiprop": "url|extmetadata|size",
        "iiurlwidth": 600,
        "format": "json",
    }
    data = None
    for attempt in range(4):
        try:
            response = requests.get("https://commons.wikimedia.org/w/api.php", params=params, headers=HEADERS, timeout=60)
            if response.ok:
                data = response.json()
                break
        except Exception:
            pass
        time.sleep(2 + attempt * 2)
    if not data:
        return None
    pages = data.get("query", {}).get("pages", {})
    candidates = []
    for page in pages.values():
        ii = (page.get("imageinfo") or [{}])[0]
        meta = ii.get("extmetadata") or {}
        title = page.get("title", "")
        if scientific.lower().replace(" ", "") not in title.lower().replace(" ", ""):
            continue
        if not (ii.get("thumburl") or ii.get("url")):
            continue
        license = meta.get("LicenseShortName", {}).get("value", "")
        if not license:
            continue
        candidates.append((title, ii, meta, license))
    if not candidates:
        return None
    title, ii, meta, license = candidates[0]
    url = ii.get("thumburl") or ii.get("url")
    creator = re.sub(r"<[^>]+>", "", meta.get("Artist", {}).get("value", "")).strip()
    credit = re.sub(r"<[^>]+>", "", meta.get("Credit", {}).get("value", "")).strip()
    if re.search(r"\b\d{4}\b", creator) or len(creator) < 3:
        creator = "Unknown"
    attribution = creator or credit or "Wikimedia Commons contributor"
    return {
        "image_url": url,
        "source_url": ii.get("descriptionurl") or f"https://commons.wikimedia.org/wiki/{title.replace(' ', '_')}",
        "creator": attribution,
        "license": license,
        "attribution": f"{attribution} / Wikimedia Commons / {license}",
        "image_source": "Wikimedia Commons",
    }


def main():
    counts = Counter()
    with (ROOT / "data/processed/gbif/bird_species_regional.csv").open() as fh:
        for row in csv.DictReader(fh):
            counts[row["species"]] += int(row["occurrence_records"] or 0)
    entries = []
    for raw, _ in counts.most_common(40):
        scientific = clean_name(raw)
        common = common_name(scientific)
        image = image_for(scientific)
        entry = {
            "scientific_name": scientific,
            "common_name": common,
            "image_path": None,
            "creator": None,
            "source_url": None,
            "license": None,
            "attribution": None,
            "image_source": None,
        }
        if image:
            ext = ".jpg"
            path = IMG / f"{slug(scientific)}{ext}"
            r = None
            for attempt in range(3):
                try:
                    r = requests.get(image["image_url"], headers=HEADERS, timeout=120)
                    if r.ok:
                        break
                except Exception:
                    pass
                time.sleep(2)
            if r is None or not r.ok:
                continue
            path.write_bytes(r.content)
            entry.update({
                "image_path": str(path),
                "creator": image["creator"],
                "source_url": image["source_url"],
                "license": image["license"],
                "attribution": image["attribution"],
                "image_source": image["image_source"],
            })
        entries.append(entry)
        print(scientific, "|", common, "|", bool(image))
        time.sleep(0.2)
    OUT.write_text(json.dumps(entries, indent=2))
    print(f"Wrote {OUT} with {sum(1 for e in entries if e['image_path'])} photos")


if __name__ == "__main__":
    main()