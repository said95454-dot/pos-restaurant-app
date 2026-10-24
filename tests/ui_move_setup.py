import os, sys, json, requests
B = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
tok = requests.post(f"{B}/api/auth/restaurant/login", json={"email": "said95454@gmail.com", "password": "pos12345"}).json()["access_token"]
H = {"Authorization": f"Bearer {tok}"}
if len(sys.argv) > 1 and sys.argv[1] == "cleanup":
    ids = json.load(open("/tmp/ui_move.json"))
    for c in requests.get(f"{B}/api/orders/kds/board", headers=H).json():
        if c.get("table_id") in ids.values():
            requests.put(f"{B}/api/orders/{c['id']}/kds-status", headers=H, json={"kds_status": "completed"})
    for tid in ids.values():
        requests.put(f"{B}/api/tables/{tid}/close", headers=H); print(requests.delete(f"{B}/api/tables/{tid}", headers=H).status_code)
    sys.exit()
used = {t["number"] for t in requests.get(f"{B}/api/tables", headers=H).json()}
def mk(n):
    while n in used: n += 1
    used.add(n)
    return requests.post(f"{B}/api/tables", headers=H, json={"number": n, "capacity": 4, "name": "TEST_ui"}).json()
a, b, c = mk(970), mk(975), mk(980)
requests.put(f"{B}/api/tables/{c['id']}/reserve", headers=H, json={"reserved_for": "TEST_Res"})
requests.put(f"{B}/api/tables/{a['id']}/open", headers=H, json={"waiter_name": "TEST_W"})
p = requests.get(f"{B}/api/products", headers=H).json()
p = p[0] if isinstance(p, list) else p
it = {"product_id": p["id"], "product_name": p["name"], "product_price": p["price"], "quantity": 2, "subtotal": p["price"] * 2, "selected_options": []}
print(requests.put(f"{B}/api/tables/{a['id']}/ticket", headers=H, json={"items": [it], "subtotal": it["subtotal"], "item_count": 2}).status_code)
ids = {"a": a["id"], "b": b["id"], "c": c["id"], "an": a["number"], "bn": b["number"], "cn": c["number"], "product": p["name"]}
json.dump({k: v for k, v in ids.items() if k in "abc"}, open("/tmp/ui_move.json", "w"))
print(json.dumps(ids))
