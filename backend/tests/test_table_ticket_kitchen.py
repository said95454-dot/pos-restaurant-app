"""Eat-first-pay-later: table ticket persistence + kitchen rounds (kitchen_tickets) + checkout no-duplicate KDS."""
import os
import json
import asyncio
import concurrent.futures
import pytest
import requests
import websockets

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
WS_BASE = BASE_URL.replace("http", "ws", 1) + "/api/ws"
EMAIL, PASSWORD = "said95454@gmail.com", "pos12345"


def H(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{BASE_URL}/api/auth/restaurant/login", json={"email": EMAIL, "password": PASSWORD}, timeout=15)
    assert r.status_code == 200
    return r.json()["access_token"]


def _num(tok):
    used = {t.get("number") for t in requests.get(f"{BASE_URL}/api/tables", headers=H(tok)).json()}
    n = 900
    while n in used:
        n += 1
    return n


@pytest.fixture
def table(token):
    r = requests.post(f"{BASE_URL}/api/tables", headers=H(token), json={"number": _num(token), "capacity": 4, "name": "TEST_ticket"})
    assert r.status_code == 200, r.text
    t = r.json()
    r = requests.put(f"{BASE_URL}/api/tables/{t['id']}/open", headers=H(token), json={"waiter_name": "TEST_Waiter"})
    assert r.status_code == 200, r.text
    yield r.json()
    # cleanup: complete kitchen cards of this table, close, delete
    for c in requests.get(f"{BASE_URL}/api/orders/kds/board", headers=H(token)).json():
        if c.get("table_id") == t["id"]:
            requests.put(f"{BASE_URL}/api/orders/{c['id']}/kds-status", headers=H(token), json={"kds_status": "completed"})
    requests.put(f"{BASE_URL}/api/tables/{t['id']}/close", headers=H(token))
    requests.delete(f"{BASE_URL}/api/tables/{t['id']}", headers=H(token))


def item(name, qty, price=5.0, opts=None, pid=None):
    return {"product_id": pid or f"TEST_{name}", "product_name": name, "product_price": price, "quantity": qty,
            "subtotal": price * qty, "selected_options": opts or []}


def put_ticket(tok, tid, items):
    payload = {"items": items, "subtotal": sum(i["subtotal"] for i in items), "item_count": sum(i["quantity"] for i in items)}
    return requests.put(f"{BASE_URL}/api/tables/{tid}/ticket", headers=H(tok), json=payload, timeout=15)


def cards(tok, tid):
    return [c for c in requests.get(f"{BASE_URL}/api/orders/kds/board", headers=H(tok)).json() if c.get("table_id") == tid]


def get_table(tok, tid):
    return next(t for t in requests.get(f"{BASE_URL}/api/tables", headers=H(tok)).json() if t["id"] == tid)


# --- Ticket persistence (root cause: string selected_options 422)
def test_ticket_with_string_options_persists(token, table):
    items = [item("Burger", 2, opts=["Sin cebolla", "Extra queso"]), item("Soda", 1, 2.0)]
    r = put_ticket(token, table["id"], items)
    assert r.status_code == 200, r.text
    t = get_table(token, table["id"])
    assert t["open_ticket"]["item_count"] == 3
    assert t["open_ticket"]["subtotal"] == 12.0
    assert t["open_ticket"]["items"][0]["selected_options"] == ["Sin cebolla", "Extra queso"]


def test_ticket_with_dict_options_also_ok(token, table):
    r = put_ticket(token, table["id"], [item("Taco", 1, opts=[{"name": "Picante", "price": 0}])])
    assert r.status_code == 200, r.text


# --- Kitchen rounds
def test_round1_merges_then_round2_after_preparing(token, table):
    tid = table["id"]
    put_ticket(token, tid, [item("Burger", 1)])
    c = cards(token, tid)
    assert len(c) == 1 and c[0]["round"] == 1 and c[0]["waiter_name"] == "TEST_Waiter"
    assert c[0]["customer_name"].startswith("Mesa")
    put_ticket(token, tid, [item("Burger", 2), item("Soda", 1, 2.0)])
    c = cards(token, tid)
    assert len(c) == 1, "round 1 should merge while new"
    q = {i["product_name"]: i["quantity"] for i in c[0]["items"]}
    assert q == {"Burger": 2, "Soda": 1}
    r = requests.put(f"{BASE_URL}/api/orders/{c[0]['id']}/kds-status", headers=H(token), json={"kds_status": "preparing"})
    assert r.status_code == 200
    put_ticket(token, tid, [item("Burger", 3), item("Soda", 1, 2.0), item("Fries", 1, 3.0)])
    c = sorted(cards(token, tid), key=lambda x: x["round"])
    assert len(c) == 2 and c[1]["round"] == 2
    q2 = {i["product_name"]: i["quantity"] for i in c[1]["items"]}
    assert q2 == {"Burger": 1, "Fries": 1}


def test_options_variant_is_separate_kitchen_line(token, table):
    tid = table["id"]
    put_ticket(token, tid, [item("Burger", 1), item("Burger", 1, opts=["Sin cebolla"])])
    c = cards(token, tid)
    assert len(c) == 1 and len(c[0]["items"]) == 2


def test_removing_item_from_new_round_updates_card(token, table):
    tid = table["id"]
    put_ticket(token, tid, [item("Burger", 2)])
    put_ticket(token, tid, [item("Burger", 1)])
    c = cards(token, tid)
    assert c[0]["items"][0]["quantity"] == 1
    put_ticket(token, tid, [])
    assert cards(token, tid) == []


def test_idempotent_resave_does_not_duplicate(token, table):
    tid = table["id"]
    items = [item("Burger", 2)]
    for _ in range(3):
        put_ticket(token, tid, items)
    c = cards(token, tid)
    assert len(c) == 1 and c[0]["items"][0]["quantity"] == 2


def test_concurrent_saves_do_not_double_send(token, table):
    """Overlapping flushes (slow network) must not double-count kitchen items."""
    tid = table["id"]
    items = [item("Burger", 2)]
    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda _: put_ticket(token, tid, items), range(4)))
    total = sum(i["quantity"] for c in cards(token, tid) for i in c["items"])
    assert len(cards(token, tid)) == 1, f"duplicate rounds: {len(cards(token, tid))}"
    assert total == 2, f"kitchen got {total} burgers instead of 2"


# --- Checkout
def test_checkout_table_order_no_duplicate_kds(token, table):
    tid = table["id"]
    items = [item("Burger", 2, opts=["Sin cebolla"])]
    put_ticket(token, tid, items)
    before = cards(token, tid)
    assert len(before) == 1
    order = {"customer_name": "TEST_Mesa", "items": items, "subtotal": 10.0, "tip": 0, "total": 10.0,
             "payment_method": "card", "table_id": tid, "table_number": table["number"]}
    r = requests.post(f"{BASE_URL}/api/orders", headers=H(token), json=order)
    assert r.status_code == 200, r.text
    o = r.json()
    assert o["kds_status"] == "completed"
    board_ids = {c["id"] for c in requests.get(f"{BASE_URL}/api/orders/kds/board", headers=H(token)).json()}
    assert o["id"] not in board_ids
    assert len(cards(token, tid)) == 1
    assert get_table(token, tid)["status"] == "billed"
    r = requests.put(f"{BASE_URL}/api/tables/{tid}/close", headers=H(token))
    t = get_table(token, tid)
    assert t["status"] == "free" and t.get("open_ticket") is None and (t.get("kitchen_round_count") or 0) == 0


def test_walkin_order_still_on_kds(token):
    order = {"customer_name": "TEST_walkin", "items": [item("Burger", 1)], "subtotal": 5.0, "tip": 0, "total": 5.0,
             "payment_method": "card"}
    r = requests.post(f"{BASE_URL}/api/orders", headers=H(token), json=order)
    assert r.status_code == 200
    oid = r.json()["id"]
    assert r.json()["kds_status"] == "new"
    ids = {c["id"] for c in requests.get(f"{BASE_URL}/api/orders/kds/board", headers=H(token)).json()}
    assert oid in ids
    requests.put(f"{BASE_URL}/api/orders/{oid}/kds-status", headers=H(token), json={"kds_status": "completed"})


# --- WS events
def test_ws_ticket_and_kitchen_events(token, table):
    async def run():
        async with websockets.connect(f"{WS_BASE}?token={token}") as ws:
            await asyncio.sleep(0.5)
            await asyncio.get_event_loop().run_in_executor(None, put_ticket, token, table["id"], [item("Burger", 1)])
            seen = set()
            try:
                while not {"table.ticket_updated", "kitchen.updated"} <= seen:
                    msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=6))
                    seen.add(msg.get("type") or msg.get("event"))
            except asyncio.TimeoutError:
                pass
            return seen
    seen = asyncio.run(run())
    assert "table.ticket_updated" in seen and "kitchen.updated" in seen, seen


# --- Iteration 19: race fix (per-table lock) + 409 on non-open table
def test_concurrent_mixed_saves_8_parallel(token, table):
    """8 parallel saves with growing carts: kitchen total must equal the final max cart (no double send)."""
    tid = table["id"]
    payloads = [[item("Burger", 2)]] * 4 + [[item("Burger", 2), item("Taco", 1)]] * 4
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda its: put_ticket(token, tid, its), payloads))
    put_ticket(token, tid, [item("Burger", 2), item("Taco", 1)])
    c = cards(token, tid)
    assert len(c) == 1, f"duplicate rounds: {len(c)}"
    q = {i["product_name"]: i["quantity"] for i in c[0]["items"]}
    assert q == {"Burger": 2, "Taco": 1}, q
    sent = get_table(token, tid).get("kitchen_sent")
    assert sum(sent.values()) == 3, sent


def test_put_ticket_on_free_table_409(token):
    r = requests.post(f"{BASE_URL}/api/tables", headers=H(token), json={"number": _num(token), "capacity": 2, "name": "TEST_free"})
    tid = r.json()["id"]
    try:
        r = put_ticket(token, tid, [item("Ghost", 1)])
        assert r.status_code == 409, r.text
        assert "detail" in r.json()
        assert cards(token, tid) == []
        t = get_table(token, tid)
        assert not (t.get("open_ticket") or {}).get("items")
    finally:
        requests.delete(f"{BASE_URL}/api/tables/{tid}", headers=H(token))


def test_put_ticket_after_close_409(token, table):
    tid = table["id"]
    assert put_ticket(token, tid, [item("Burger", 1)]).status_code == 200
    for c in cards(token, tid):
        requests.put(f"{BASE_URL}/api/orders/{c['id']}/kds-status", headers=H(token), json={"kds_status": "completed"})
    assert requests.put(f"{BASE_URL}/api/tables/{tid}/close", headers=H(token)).status_code == 200
    r = put_ticket(token, tid, [item("Burger", 3)])
    assert r.status_code == 409, r.text
    assert cards(token, tid) == []


def test_put_ticket_404_unknown(token):
    assert put_ticket(token, "nonexistent-xyz", [item("X", 1)]).status_code == 404


def test_concurrent_put_and_checkout_no_duplicate(token, table):
    """Ticket flush racing with POST /orders must not create two kitchen rounds."""
    tid = table["id"]
    items = [item("Burger", 2)]
    order = {"items": items, "total": 10.0, "subtotal": 10.0, "tip": 0, "payment_method": "card",
             "table_id": tid, "customer_name": "TEST_race"}
    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        fs = [ex.submit(put_ticket, token, tid, items) for _ in range(3)]
        fo = ex.submit(lambda: requests.post(f"{BASE_URL}/api/orders", headers=H(token), json=order, timeout=15))
        [f.result() for f in fs]
        ro = fo.result()
    assert ro.status_code == 200, ro.text
    c = cards(token, tid)
    total = sum(i["quantity"] for x in c for i in x["items"])
    assert len(c) == 1 and total == 2, (len(c), total)
    oid = ro.json()["id"]
    board_ids = [x["id"] for x in requests.get(f"{BASE_URL}/api/orders/kds/board", headers=H(token)).json()]
    assert oid not in board_ids
