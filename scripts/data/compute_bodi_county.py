#!/usr/bin/env python3
import csv, math, json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
INP = ROOT / 'data/processed/gbif/county_species_year.csv'
OUT = ROOT / 'data/processed/gbif/bodi_county_annual.csv'

# load species counts per county-year
by = defaultdict(lambda: defaultdict(int))  # (county,year)->species->count
with INP.open() as f:
    for r in csv.DictReader(f):
        by[(r['county_code'], int(r['year']))][r['species']] += int(float(r['record_count']))

def rarefied_richness(counts, n=100):
    N=sum(counts.values())
    if N<=0: return 0.0
    if n>=N: return float(len([v for v in counts.values() if v>0]))
    S=0.0
    for ni in counts.values():
        if ni<=0: continue
        if N-ni < n:
            S += 1.0
        else:
            logp = 0.0
            # C(N-ni,n)/C(N,n)
            for i in range(n):
                logp += math.log((N-ni-i)/(N-i))
            S += 1.0 - math.exp(logp)
    return S

def rarefied_shannon(counts, n=100):
    N=sum(counts.values())
    vals=[v for v in counts.values() if v>0]
    if not vals: return None
    if N<=n:
        tot=sum(vals); h=0.0
        for c in vals:
            p=c/tot
            if p>0: h -= p*math.log(p)
        return h
    # expected proportions via rarefaction subsample approximation: use scaled counts
    scale=n/N
    adj=[v*scale for v in vals]
    tot=sum(adj); h=0.0
    for c in adj:
        p=c/tot
        if p>0: h -= p*math.log(p)
    return h

years=[2022,2023,2024,2025]
counties=sorted({c for c,_ in by.keys()})

# compute raw stats
stats={}
for yr in years:
    for c in counties:
        counts=by.get((c,yr), {})
        N=sum(counts.values())
        richness=len([v for v in counts.values() if v>0])
        rr=rarefied_richness(counts,100) if N>0 else 0.0
        rs=rarefied_shannon(counts,100) if N>0 else None
        stats[(c,yr)]={'county_code':c,'year':yr,'record_count':N,'observed_richness':richness,'rarefied_richness':round(rr,6),'rarefied_shannon':(round(rs,6) if rs is not None else None)}

# reference per year across full county set
refs={}
for yr in years:
    vals=[stats[(c,yr)] for c in counties]
    ref_r=max((v['rarefied_richness'] for v in vals), default=0.0)
    ref_h=max((v['rarefied_shannon'] for v in vals if v['rarefied_shannon'] is not None), default=0.0)
    refs[yr]={'ref_rarefied_richness':ref_r,'ref_rarefied_shannon':ref_h}

rows=[]
for yr in years:
    ref_r=refs[yr]['ref_rarefied_richness']
    ref_h=refs[yr]['ref_rarefied_shannon']
    for c in counties:
        v=stats[(c,yr)]
        N=v['record_count']
        insufficient=N < 100
        low_conf = (100 <= N < 300)
        bodi=None; rnorm=None; hnorm=None
        if not insufficient and ref_r>0 and ref_h and ref_h>0 and v['rarefied_shannon'] is not None:
            rnorm = min(1.0, v['rarefied_richness']/ref_r)
            hnorm = min(1.0, v['rarefied_shannon']/ref_h)
            bodi = (0.70*rnorm + 0.30*hnorm)*100
        rows.append({
            'county_code':c,'year':yr,'record_count':N,'observed_richness':v['observed_richness'],
            'rarefied_richness':v['rarefied_richness'],'rarefied_shannon':v['rarefied_shannon'],
            'r_norm': round(rnorm,6) if rnorm is not None else None,
            'h_norm': round(hnorm,6) if hnorm is not None else None,
            'bodi': round(bodi,4) if bodi is not None else None,
            'insufficient_data': 'true' if insufficient else 'false',
            'low_confidence': 'true' if low_conf else 'false',
            'reference_rarefied_richness': round(ref_r,6),
            'reference_rarefied_shannon': round(ref_h,6),
            'reference_scope':'all_counties_same_year'
        })

OUT.parent.mkdir(parents=True, exist_ok=True)
with OUT.open('w', newline='') as f:
    w=csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader(); w.writerows(rows)
print(f'Wrote {len(rows)} rows to {OUT}')
