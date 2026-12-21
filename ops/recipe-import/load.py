"""Load recipes from a data file into a Cumin app through its API.

Usage: load.py <data.py> --ledger <ledger.json> [--base http://127.0.0.1:8080] [--dry]

<data.py> defines R (the recipes) and NEW (ingredients to create); see
example_data.py. Keep real data files outside git: they hold household data.

--dry   creates nothing. It lists the new ingredients and every ingredient
        line the app cannot weigh (unit without a stored portion), which
        would be rejected or get a wrong weight. Fix those first.
Without --dry: creates the new ingredients (with nutrition from the app's
own FDC match where NEW names a query), then each recipe. The ledger maps
Import ID -> recipe id and is written after each recipe, so a rerun skips
what is already in. Back up the app before a live run.
"""
import importlib.util
import json
import os
import sys
import urllib.error
import urllib.request

def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default

DATA, LEDGER = sys.argv[1], arg('--ledger')
BASE = arg('--base', 'http://127.0.0.1:8080').rstrip('/') + '/api'
DRY = '--dry' in sys.argv
if not LEDGER:
    sys.exit('--ledger <file> is required')
spec = importlib.util.spec_from_file_location('recipe_data_file', DATA)
data = importlib.util.module_from_spec(spec)
spec.loader.exec_module(data)
R, NEW = data.R, getattr(data, 'NEW', {})

MASS = {'g', 'kg', 'oz', 'lb', 'mg'}
VOLUME = {'ml', 'l', 'tsp', 'tbsp', 'cup'}

def call(method, path, body=None):
    req = urllib.request.Request(BASE + path, None if body is None else json.dumps(body).encode(),
                                 {'Content-Type': 'application/json'}, method=method)
    try:
        with urllib.request.urlopen(req) as r:
            s = r.read()
            return json.loads(s) if s else {}
    except urllib.error.HTTPError as e:
        # error.invalid_body is the app's key for any validation error, not only bad JSON.
        raise RuntimeError(f'{method} {path} {e.code} {e.read().decode()[:300]}')

def all_leaves():
    names, off = {}, 0
    while True:
        page = call('GET', f'/foods?kind=leaf&limit=500&offset={off}')
        for f in page['items']:
            names[f['name']] = f['id']
        off += len(page['items'])
        if not page['items'] or off >= page['total']:
            return names

def portions(food_id):
    p = call('GET', f'/foods/{food_id}/portions')
    p = p.get('items', p) if isinstance(p, dict) else p
    return {x['unit'] for x in p}

def fdc_match(query):
    """The app's own matcher; accept its pick only if it is an FDC food not already in the app."""
    ld = {"@context": "https://schema.org", "@type": "Recipe", "name": "probe", "recipeYield": "1",
          "recipeIngredient": [f"100 g {query}"], "recipeInstructions": ["x"]}
    html = "<html lang=en><script type='application/ld+json'>" + json.dumps(ld) + "</script></html>"
    m = call('POST', '/import/extract', {'lang': 'en', 'html': html})['draft']['ingredients'][0]['match']
    c = m['candidates'][m['pick']]
    if not c.get('fdc_id') or c.get('existing_id'):
        raise RuntimeError(f'no new FDC food for {query!r}: matcher picked {c.get("name")!r}')
    return c

leaves = all_leaves()
for name, (query, grams_per_ml) in NEW.items():
    if name in leaves:
        continue
    body = {'kind': 'leaf', 'name': name, 'source': 'manual'}
    if query:
        c = fdc_match(query)
        body.update({k: v for k, v in c.items() if k.endswith('_100g') and v is not None})
        body.update(source='fdc', fdc_id=str(c['fdc_id']))
        print(f'{"would create" if DRY else "create"} {name}: FDC {c["fdc_id"]} {c.get("name")!r}, {c.get("kcal_100g")} kcal/100 g')
    else:
        print(f'{"would create" if DRY else "create"} {name}: no nutrition')
    if DRY:
        continue
    fid = call('POST', '/foods', body)['id']
    if grams_per_ml:
        call('POST', f'/foods/{fid}/portions', {'unit': 'ml', 'grams': grams_per_ml})
    leaves[name] = fid

problems, cache = 0, {}
for r in R:
    for k in r['kids']:
        f = k['food']
        if f not in leaves and f not in NEW:
            print('MISSING INGREDIENT', r['name'], '|', f); problems += 1; continue
        if k['to_taste'] or k['unit'] in MASS or f not in leaves:
            continue
        if f not in cache:
            cache[f] = portions(leaves[f])
        p = cache[f]
        # A volume unit needs an ml density; "pinch", "piece" and "clove" need that exact portion.
        # Explicit grams only help when no portion or density applies.
        ok = k['unit'] in p or (k['unit'] in VOLUME and 'ml' in p) or (k['grams'] and k['unit'] not in ('pinch',))
        if not ok:
            print('NO PORTION', r['name'], '|', f, k['amount'], k['unit'], '| has', sorted(p)); problems += 1
print('problems:', problems)
if DRY or problems:
    sys.exit(1 if problems else 0)

ledger = json.load(open(LEDGER)) if os.path.exists(LEDGER) else {}
for r in R:
    rid = r['id']
    if rid in ledger:
        print('skip', rid, ledger[rid]); continue
    tags, notes = list(r['tags']), []
    if r.get('check'):
        tags.append('check amounts'); notes.append('CHECK: ' + r['check'])
    if r.get('portions') is None:
        tags.append('servings missing')
        notes.append('Servings: the original does not give a number.' + (' ' + r['makes'] if r.get('makes') else ''))
    elif r.get('makes'):
        notes.append(r['makes'])
    if r.get('extra_notes'):
        notes.append(r['extra_notes'])
    notes.append('Original ingredients:\n' + '\n'.join('- ' + o for o in r['orig']))
    notes.append(f"Imported from: {r['source']}\nImport ID: {rid}")
    body = {'kind': 'composed', 'name': r['name'], 'role': r['role'],
            'reference_portions': float(r.get('portions') or 4),  # the app needs a number; 4 is the stand-in
            'notes': '\n\n'.join(notes), 'tags': tags,
            'instructions': [{'step_number': i + 1, 'text': s} for i, s in enumerate(r['steps'])],
            'children': [{'child_id': leaves[k['food']], 'amount': k['amount'], 'unit': k['unit'], 'grams': k['grams'],
                          'sort_order': j, 'to_taste': k['to_taste']} for j, k in enumerate(r['kids'])]}
    if r.get('prep'):
        body['prep_minutes'] = r['prep']
    if r.get('cook'):
        body['cook_minutes'] = r['cook']
    fid = call('POST', '/foods', body)['id']
    ledger[rid] = fid
    with open(LEDGER, 'w') as f:
        json.dump(ledger, f, indent=1)
    print('created', fid, r['name'])
