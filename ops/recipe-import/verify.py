"""Check that the model copied its text from the page.

Usage: verify.py <jobs.json> <out.json>
For every recipe in out.json, every ingredient line and step must appear in
its source pages (case, spaces and punctuation ignored). Prints each recipe
with its counts and every line that is not found. A line that is not found is
either an OCR fix (fine) or an invention (read the page image).
"""
import json
import re
import sys

def norm(s):
    return re.sub(r'[^a-z0-9½¼¾⅓⅔]+', '', s.lower())

jobs = json.load(open(sys.argv[1], encoding='utf-8'))
out = json.load(open(sys.argv[2], encoding='utf-8'))
for key, r in out.items():
    if 'error' in r:
        print(f'{key}: ERROR {r["error"]}')
        continue
    src = norm(' '.join(open(p, encoding='utf-8').read() for p in jobs[key]))
    lines = r.get('ingredients', []) + r.get('steps', [])
    bad = [x for x in lines if norm(x) not in src]
    print(f"{key}: {r.get('title')} | serves {r.get('servings')} | {len(r.get('ingredients', []))} ingredients, "
          f"{len(r.get('steps', []))} steps | not verbatim: {len(bad)}")
    for b in bad:
        print('    !', b[:140])
