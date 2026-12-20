"""Plan step 1 over HTTP: linked lunch, exact and surplus, against a disposable Plantry.

Uses only the endpoints and payloads the web UI sends (frontend/src/lib/api/*.ts).
Usage: python3 -I step1_http.py http://127.0.0.1:18772
"""
import json
import sys
import urllib.request

BASE = sys.argv[1].rstrip("/") + "/api"
results = []


def call(method, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + path, data=data, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{method} {path} -> {e.code}: {e.read().decode()[:500]}")


def check(name, got, want):
    ok = abs(got - want) < 1e-6 if isinstance(want, (int, float)) else got == want
    results.append((name, ok, got, want))
    print(("PASS" if ok else "FAIL"), name, "got", got, "want", want)


def rice_grams(frm, to):
    lst = call("GET", f"/shopping-list?from={frm}&to={to}&today=2026-12-20")
    items = [i for s in lst["sections"] for i in s["items"] if i["name"] == "Rice"]
    assert len(items) == 1, lst
    return items[0]["total_grams"], len(items[0]["used_in"]), items[0]["display"]


def plate_macros(start, plate_id):
    cells = call("GET", f"/plan?start={start}")["cells"]
    hit = [c for c in cells if (c.get("plate") or {}).get("id") == plate_id]
    assert len(hit) == 1 and hit[0]["macros"], hit
    return hit[0]["macros"]


# ---- setup: household of 2, lunch + dinner slots, rice leaf, two recipes
call("PUT", "/profile", {**call("GET", "/profile"), "household_portions": 2})
slots = {s["name_key"]: s["id"] for s in call("GET", "/settings/slots")["items"]}
for i, k in enumerate(["slot.lunch", "slot.dinner"]):
    if k not in slots:
        slots[k] = call("POST", "/settings/slots", {"name_key": k, "icon": "sun" if i == 0 else "moon",
                                                    "sort_order": i + 1, "active": True, "kind": "meal"})["id"]
lunch, dinner = slots["slot.lunch"], slots["slot.dinner"]
rice = call("POST", "/foods", {"kind": "leaf", "name": "Rice", "source": "manual", "kcal_100g": 360,
                               "protein_100g": 7, "fat_100g": 0.6, "carbs_100g": 80})["id"]


def recipe(name, portions, grams):
    return call("POST", "/foods", {"kind": "composed", "name": name, "role": "main",
                                   "reference_portions": portions, "keep_days": 4,
                                   "children": [{"child_id": rice, "amount": grams, "unit": "g",
                                                 "grams": grams, "sort_order": 0}]})["id"]


curry = recipe("Linked curry", 4, 300)      # 75 g rice per portion
bowl = recipe("Rice bowl", 2, 150)          # 75 g per portion, 2 eaters -> 150 g


def scenario(label, mon, days, surplus):
    print(f"\n== {label}: week {mon}..{days[6]}")
    d = call("POST", "/plates", {"date": days[0], "slot_id": dinner, "eaters": 3,
                                 "components": [{"food_id": curry, "portions": 1}]})
    sid = d["components"][0]["cook_session_id"]
    s = call("POST", f"/cook-sessions/{sid}/leftovers", {"cells": [{"date": days[1], "slot_id": lunch}]})
    check(f"{label}: session portions after leftovers", s["portions"], 5)
    call("POST", "/plates", {"date": days[3], "slot_id": dinner, "eaters": 2,
                             "components": [{"food_id": bowl, "portions": 1}]})
    before = 5
    if surplus:
        s = call("PUT", f"/cook-sessions/{sid}", {"portions": 6, "frozen_portions": 0, "note": None})
        before = 6
    lunch_plate = [l for l in s["links"] if l["date"] == days[1]][0]["plate_id"]
    lp = call("GET", f"/plates/{lunch_plate}")
    check(f"{label}: lunch eaters before", lp["eaters"], 2)
    g, n, disp = rice_grams(days[0], days[6])
    check(f"{label}: rice before ({before} portions)", g, 75 * before + 150)
    check(f"{label}: rice contributions", n, 2)
    m0 = plate_macros(mon, d["id"])
    # The eaters patch PlateSheet.tsx sends: PUT /plates/{id} {eaters}
    call("PUT", f"/plates/{lunch_plate}", {"eaters": 1})
    s2 = call("GET", f"/cook-sessions/{sid}")
    after = 4 if not surplus else 6
    check(f"{label}: session portions after eaters 2->1", s2["portions"], after)
    check(f"{label}: links after", [l["portions"] for l in s2["links"]], [3, 1])
    check(f"{label}: surplus reported", s2["surplus"], 0 if not surplus else 2)
    g2, _, _ = rice_grams(days[0], days[6])
    check(f"{label}: rice after (reloaded list)", g2, 75 * after + 150)
    m1 = plate_macros(mon, d["id"])
    check(f"{label}: dinner macros unchanged after edit", m1, m0)
    check(f"{label}: dinner eaters unchanged", call("GET", f"/plates/{d['id']}")["eaters"], 3)
    # UI undo = same patch with the prior eaters
    call("PUT", f"/plates/{lunch_plate}", {"eaters": 2})
    s3 = call("GET", f"/cook-sessions/{sid}")
    g3, _, _ = rice_grams(days[0], days[6])
    check(f"{label}: undo session portions", s3["portions"], before)
    check(f"{label}: undo rice", g3, 75 * before + 150)
    check(f"{label}: dinner macros unchanged after undo", plate_macros(mon, d["id"]), m0)
    print("   dinner macros/eater:", json.dumps(m0))


import datetime as dt
for label, mon, surplus in [("exact", dt.date(2027, 1, 4), False), ("surplus", dt.date(2027, 1, 11), True)]:
    days = [(mon + dt.timedelta(i)).isoformat() for i in range(7)]
    scenario(label, mon.isoformat(), days, surplus)

print("\nSUMMARY", sum(ok for _, ok, _, _ in results), "/", len(results), "passed")
