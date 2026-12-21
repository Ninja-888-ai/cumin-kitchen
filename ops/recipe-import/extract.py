"""Turn printed recipe pages into JSON with the local model (Ollama).

Usage: extract.py <jobs.json> <out.json> [--model inkling-2-mini]

jobs.json maps a key to the page files of one recipe:
  {"molasses-cookies": ["pages/p10.txt", "pages/p11.txt"]}
Writes out.json: key -> {title, servings, prep_minutes, cook_minutes,
ingredients, steps, notes}. Saves after each recipe, so a stopped run keeps
what it has. Only for printed pages: the model makes real errors on
handwriting. Check the result with verify.py.
"""
import json
import sys
import time
import urllib.request

OLLAMA = 'http://127.0.0.1:11434/api/chat'
jobs_path, out_path = sys.argv[1], sys.argv[2]
model = sys.argv[sys.argv.index('--model') + 1] if '--model' in sys.argv else 'inkling-2-mini'

SCHEMA = {"type": "object", "properties": {
    "title": {"type": "string"}, "servings": {"type": ["number", "null"]},
    "prep_minutes": {"type": ["integer", "null"]}, "cook_minutes": {"type": ["integer", "null"]},
    "ingredients": {"type": "array", "items": {"type": "string"}},
    "steps": {"type": "array", "items": {"type": "string"}}, "notes": {"type": "string"}},
    "required": ["title", "servings", "prep_minutes", "cook_minutes", "ingredients", "steps", "notes"]}
PROMPT = ("Turn this scanned recipe text into JSON. Copy every ingredient line verbatim (one per array item; join lines "
          "broken mid-item). Copy steps verbatim. Put tips, variations and personal notes in notes. Leave out ads, "
          "nutrition facts, ratings and page furniture. Do not invent anything.\n\n")

jobs = json.load(open(jobs_path, encoding='utf-8'))
out = {}
for key, pages in jobs.items():
    src = '\n'.join(open(p, encoding='utf-8').read() for p in pages)
    body = {"model": model, "stream": False, "think": False, "format": SCHEMA,
            "options": {"temperature": 0, "num_ctx": 16384},
            "messages": [{"role": "user", "content": PROMPT + src}]}
    t = time.time()
    try:
        req = urllib.request.Request(OLLAMA, json.dumps(body).encode(), {'Content-Type': 'application/json'})
        with urllib.request.urlopen(req, timeout=900) as r:
            out[key] = json.loads(json.load(r)['message']['content'])
    except Exception as e:  # keep going; the key shows the error
        out[key] = {'error': str(e)}
    print(f'{key} {time.time() - t:.0f} s', flush=True)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
