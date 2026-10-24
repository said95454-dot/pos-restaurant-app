# Setup/cleanup helper for iteration 21 (Cobrar y liberar) UI tests
import os, sys, json, requests
BASE = os.environ['REACT_APP_BACKEND_URL'].rstrip('/') + '/api'
s = requests.Session()
r = s.post(f"{BASE}/auth/restaurant/login", json={"email": "said95454@gmail.com", "password": "pos12345"})
tok = r.json().get("token") or r.json().get("access_token")
s.headers["Authorization"] = f"Bearer {tok}"
NUMS = [91, 92, 93]
mode = sys.argv[1]
tables = s.get(f"{BASE}/tables").json()
if mode == "setup":
    prods = s.get(f"{BASE}/products").json()
    p = prods[0]
    out = {}
    for n in NUMS:
        ex = next((t for t in tables if t["number"] == n), None)
        if ex:
            s.put(f"{BASE}/tables/{ex['id']}/close"); s.delete(f"{BASE}/tables/{ex['id']}")
        t = s.post(f"{BASE}/tables", json={"number": n, "capacity": 4}).json()
        s.put(f"{BASE}/tables/{t['id']}/open", json={"waiter_id": None, "waiter_name": None})
        if n != 92:
            item = {"product_id": p["id"], "product_name": "TEST_" + p["name"], "product_price": p["price"], "quantity": 2, "subtotal": p["price"] * 2}
            rr = s.put(f"{BASE}/tables/{t['id']}/ticket", json={"items": [item], "subtotal": p["price"] * 2, "item_count": 2})
            print(n, rr.status_code)
        out[n] = t["id"]
    print(json.dumps(out))
elif mode == "state":
    for t in tables:
        if t["number"] in NUMS:
            print(t["number"], t["id"], t["status"], (t.get("open_ticket") or {}).get("item_count"))
elif mode == "cleanup":
    for t in tables:
        if t["number"] in NUMS:
            s.put(f"{BASE}/tables/{t['id']}/close"); print("del", t["number"], s.delete(f"{BASE}/tables/{t['id']}").status_code)
    for o in s.get(f"{BASE}/orders/kds/board").json():
        if "Mesa 9" in str(o.get("customer_name", "")) or "TEST_" in json.dumps(o) or str(o.get("table_number")) in ("91", "92", "93"):
            print("kds", s.put(f"{BASE}/orders/{o['id']}/kds-status", json={"kds_status": "completed"}).status_code)
