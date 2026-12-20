"""Plan step 3: seed recovery data, or verify it on a restored instance.

Usage: python3 -I step3_recovery.py seed   http://127.0.0.1:18772 <jpeg> <state.json>
       python3 -I step3_recovery.py verify http://127.0.0.1:18773 <state.json>
"""
import datetime as dt
import hashlib
import json
import sys
import urllib.request

mode, base = sys.argv[1], sys.argv[2].rstrip("/")
API = base + "/api"
results = []


def call(method, path, body=None, raw=None, ctype="application/json"):
    data = raw if raw is not None else (None if body is None else json.dumps(body).encode())
    req = urllib.request.Request(API + path, data=data, method=method, headers={"Content-Type": ctype})
    try:
        with urllib.request.urlopen(req) as r:
            b = r.read()
            return json.loads(b) if b else None
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{method} {path} -> {e.code}: {e.read().decode()[:500]}")


def check(name, got, want):
    ok = got == want
    results.append(ok)
    print(("PASS" if ok else "FAIL"), name, "got", got, "want", want)


WEEK = [(dt.date(2027, 1, 18) + dt.timedelta(i)).isoformat() for i in range(7)]  # Mon..Sun


def snapshot():
    slots = {s["name_key"]: s["id"] for s in call("GET", "/settings/slots")["items"]}
    foods = call("GET", "/foods?kind=composed")
    foods = foods.get("items", foods) if isinstance(foods, dict) else foods
    rec = [f for f in foods if f["name"] == "Recovery dal"][0]
    full = call("GET", f"/foods/{rec['id']}")
    avail = call("GET", f"/availability?from={WEEK[0]}&to={WEEK[6]}")["items"]
    absent = sorted((c["date"], c["slot_id"], c["mode"], c["note"]) for c in avail if c["source"] == "override")
    plan = call("GET", f"/plan?start={WEEK[0]}")
    plates = sorted((c["date"], c["slot_id"], c["plate"]["eaters"],
                     [(p.get("food_name"), p.get("portions"), p.get("cook_session_id") is not None)
                      for p in c["plate"]["components"]])
                    for c in plan["cells"] if c.get("plate"))
    sessions = []
    for s in plan["sessions"]:
        g = call("GET", f"/cook-sessions/{s['id']}")
        sessions.append((g["food_name"], g["cook_date"], g["portions"], g["surplus"],
                         [(l["date"], l["slot_id"], l["portions"], l["kind"]) for l in g["links"]]))
    sets = {i["key"]: i for i in call("GET", "/settings")["items"]}
    fdc = sets["fdc.api_key"]
    img_path = full.get("image_path")
    img_sha = None
    if img_path:
        url = img_path if img_path.startswith("http") else base + ("" if img_path.startswith("/") else "/images/") + img_path
        with urllib.request.urlopen(url) as r:
            img_sha = hashlib.sha256(r.read()).hexdigest()
    return {
        "slots": slots,
        "recipe": {"name": full["name"], "tags": sorted(full.get("tags") or []),
                   "reference_portions": full["reference_portions"], "image_path": img_path,
                   "image_sha256": img_sha, "children": [(c.get("child_name") or c.get("name"), c["grams"])
                                                         for c in full.get("children", [])]},
        "household_portions": call("GET", "/profile")["household_portions"],
        "absences": absent,
        "plates": plates,
        "sessions": sorted(sessions),
        "fdc_key": {"source": fdc["source"], "masked": fdc.get("masked_preview")},
    }


if mode == "seed":
    jpeg, state = sys.argv[3], sys.argv[4]
    call("PUT", "/profile", {**call("GET", "/profile"), "household_portions": 2})
    slots = {s["name_key"]: s["id"] for s in call("GET", "/settings/slots")["items"]}
    for i, k in enumerate(["slot.lunch", "slot.dinner"]):
        if k not in slots:
            slots[k] = call("POST", "/settings/slots", {"name_key": k, "icon": "sun", "sort_order": i + 1,
                                                        "active": True, "kind": "meal"})["id"]
    lunch, dinner = slots["slot.lunch"], slots["slot.dinner"]
    lentils = call("POST", "/foods", {"kind": "leaf", "name": "Red lentils", "source": "manual",
                                      "kcal_100g": 350, "protein_100g": 24, "fat_100g": 1.5, "carbs_100g": 60})["id"]
    dal = call("POST", "/foods", {"kind": "composed", "name": "Recovery dal", "role": "main",
                                  "reference_portions": 4, "keep_days": 4, "freezable": True,
                                  "tags": ["vegetarian", "batch-cook"],
                                  "children": [{"child_id": lentils, "amount": 250, "unit": "g", "grams": 250, "sort_order": 0}],
                                  "instructions": [{"step_number": 1, "text": "Simmer lentils."}]})["id"]
    boundary = "----cuminboundary"
    img = open(jpeg, "rb").read()
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"image.jpg\"\r\n"
            f"Content-Type: image/jpeg\r\n\r\n").encode() + img + f"\r\n--{boundary}--\r\n".encode()
    print("upload:", call("POST", f"/foods/{dal}/image", raw=body, ctype=f"multipart/form-data; boundary={boundary}"))
    d = call("POST", "/plates", {"date": WEEK[0], "slot_id": dinner, "eaters": 3,
                                 "components": [{"food_id": dal, "portions": 1}]})
    sid = d["components"][0]["cook_session_id"]
    call("POST", f"/cook-sessions/{sid}/leftovers", {"cells": [{"date": WEEK[1], "slot_id": lunch}]})
    call("PUT", f"/availability/{WEEK[2]}/{dinner}", {"mode": "none", "note": "Dinner out"})
    call("PUT", "/settings/fdc.api_key", {"value": "dummy-test-key-0000"})
    snap = snapshot()
    json.dump(snap, open(state, "w"), indent=1)
    print(json.dumps(snap, indent=1))
else:
    want = json.load(open(sys.argv[3]))
    got = json.loads(json.dumps(snapshot()))  # tuples -> lists, like the saved file
    for k in want:
        check(k, got[k], want[k])
    check("recipe has a photo", bool(got["recipe"]["image_sha256"]), True)
    check("absence present", len(got["absences"]) >= 1, True)
    check("linked leftover present", any(len(s[4]) == 2 for s in got["sessions"]), True)
    print("SUMMARY", sum(results), "/", len(results), "passed")
