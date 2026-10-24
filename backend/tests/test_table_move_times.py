"""Iteration 20: Mover Mesa (PUT /api/tables/{id}/move) + Tiempo por Mesa (opened_at / last_order_at)."""
import os
import json
import asyncio
from datetime import datetime, timezone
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
    n = 950
    while n in used:
        n += 1
    return n


def item(name, qty, price=5.0, opts=None):
    return {"product_id": f"TEST_{name}", "product_name": name, "product_price": price, "quantity": qty,
            "subtotal": price * qty, "selected_options": opts or []}


def put_ticket(tok, tid, items):
    payload = {"items": items, "subtotal": sum(i["subtotal"] for i in items), "item_count": sum(i["quantity"] for i in items)}
    return requests.put(f"{BASE_URL}/api/tables/{tid}/ticket", headers=H(tok), json=payload, timeout=15)


def cards(tok, tid):
    return [c for c in requests.get(f"{BASE_URL}/api/orders/kds/board", headers=H(tok)).json() if c.get("table_id") == tid]


def get_table(tok, tid):
    return next(t for t in requests.get(f"{BASE_URL}/api/tables", headers=H(tok)).json() if t["id"] == tid)


def move(tok, src, dst):
    return requests.put(f"{BASE_URL}/api/tables/{src}/move", headers=H(tok), json={"target_table_id": dst}, timeout=15)


def parse_utc(s):
    s = str(s)
    if not (s.endswith("Z") or "+" in s[10:]):
        s += "Z"
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


@pytest.fixture
def mk(token):
    created = []

    def _make(open_=False, name="TEST_move"):
        r = requests.post(f"{BASE_URL}/api/tables", headers=H(token), json={"number": _num(token), "capacity": 4, "name": name})
        assert r.status_code == 200, r.text
        t = r.json()
        created.append(t["id"])
        if open_:
            r = requests.put(f"{BASE_URL}/api/tables/{t['id']}/open", headers=H(token), json={"waiter_name": "TEST_Waiter"})
            assert r.status_code == 200
            t = r.json()
        return t
    yield _make
    board = requests.get(f"{BASE_URL}/api/orders/kds/board", headers=H(token)).json()
    for c in board:
        if c.get("table_id") in created:
            requests.put(f"{BASE_URL}/api/orders/{c['id']}/kds-status", headers=H(token), json={"kds_status": "completed"})
    for tid in created:
        requests.put(f"{BASE_URL}/api/tables/{tid}/close", headers=H(token))
        requests.delete(f"{BASE_URL}/api/tables/{tid}", headers=H(token))


# --- Move validation
def test_move_same_id_400(token, mk):
    a = mk(open_=True)
    assert move(token, a["id"], a["id"]).status_code == 400


def test_move_unknown_404(token, mk):
    a = mk(open_=True)
    assert move(token, a["id"], "nonexistent-xyz").status_code == 404
    b = mk()
    assert move(token, "nonexistent-xyz", b["id"]).status_code == 404


def test_move_from_free_source_400(token, mk):
    a, b = mk(), mk()
    r = move(token, a["id"], b["id"])
    assert r.status_code == 400 and "detail" in r.json()


def test_move_to_occupied_target_400(token, mk):
    a, b = mk(open_=True), mk(open_=True)
    r = move(token, a["id"], b["id"])
    assert r.status_code == 400
    assert get_table(token, a["id"])["status"] == "occupied"
    assert get_table(token, b["id"])["status"] == "occupied"


def test_move_to_billed_target_400(token, mk):
    a, b = mk(open_=True), mk(open_=True)
    requests.put(f"{BASE_URL}/api/tables/{b['id']}/bill", headers=H(token))
    assert move(token, a["id"], b["id"]).status_code == 400


def test_move_without_auth_401(mk):
    r = requests.put(f"{BASE_URL}/api/tables/x/move", json={"target_table_id": "y"})
    assert r.status_code in (401, 403)


# --- Move success + data
def test_move_to_free_transfers_everything(token, mk):
    a, b = mk(open_=True), mk()
    items = [item("Burger", 2, opts=["Sin cebolla"]), item("Soda", 1, 2.0)]
    assert put_ticket(token, a["id"], items).status_code == 200
    src_before = get_table(token, a["id"])
    c = cards(token, a["id"])
    assert len(c) == 1
    r = move(token, a["id"], b["id"])
    assert r.status_code == 200, r.text
    tgt = r.json()
    assert "_id" not in tgt
    assert tgt["status"] == "occupied" and tgt["waiter_name"] == "TEST_Waiter"
    assert tgt["opened_at"] == src_before["opened_at"]
    assert tgt["last_order_at"] == src_before["last_order_at"] and tgt["last_order_at"]
    assert tgt["open_ticket"]["item_count"] == 3
    assert tgt["kitchen_sent"] == src_before["kitchen_sent"]
    assert tgt["kitchen_round_id"] == src_before["kitchen_round_id"]
    src = get_table(token, a["id"])
    assert src["status"] == "free" and src.get("open_ticket") is None and src.get("waiter_name") is None
    assert src.get("opened_at") is None and src.get("last_order_at") is None and not src.get("kitchen_sent")
    assert cards(token, a["id"]) == []
    c2 = cards(token, b["id"])
    assert len(c2) == 1 and c2[0]["id"] == c[0]["id"]
    assert c2[0]["customer_name"] == f"Mesa {b['number']}" and c2[0]["table_number"] == b["number"]


def test_move_to_reserved_clears_reservation(token, mk):
    a, b = mk(open_=True), mk()
    r = requests.put(f"{BASE_URL}/api/tables/{b['id']}/reserve", headers=H(token), json={"reserved_for": "TEST_Juan"})
    assert r.status_code == 200, r.text
    r = move(token, a["id"], b["id"])
    assert r.status_code == 200
    t = get_table(token, b["id"])
    assert t["status"] == "occupied" and t.get("reserved_for") is None


def test_move_billed_source_keeps_billed(token, mk):
    a, b = mk(open_=True), mk()
    requests.put(f"{BASE_URL}/api/tables/{a['id']}/bill", headers=H(token))
    r = move(token, a["id"], b["id"])
    assert r.status_code == 200
    assert get_table(token, b["id"])["status"] == "billed"
    assert get_table(token, a["id"])["status"] == "free"


def test_re_move_from_freed_source_400(token, mk):
    a, b, c = mk(open_=True), mk(), mk()
    assert move(token, a["id"], b["id"]).status_code == 200
    assert move(token, a["id"], c["id"]).status_code == 400


def test_completed_cards_not_repointed(token, mk):
    a, b = mk(open_=True), mk()
    put_ticket(token, a["id"], [item("Burger", 1)])
    c = cards(token, a["id"])[0]
    requests.put(f"{BASE_URL}/api/orders/{c['id']}/kds-status", headers=H(token), json={"kds_status": "preparing"})
    put_ticket(token, a["id"], [item("Burger", 1), item("Taco", 1)])
    cs = sorted(cards(token, a["id"]), key=lambda x: x["round"])
    assert len(cs) == 2
    requests.put(f"{BASE_URL}/api/orders/{cs[0]['id']}/kds-status", headers=H(token), json={"kds_status": "completed"})
    assert move(token, a["id"], b["id"]).status_code == 200
    moved = cards(token, b["id"])
    assert len(moved) == 1 and moved[0]["id"] == cs[1]["id"] and moved[0]["round"] == 2


# --- After move: kitchen continuation & checkout
def test_after_move_add_items_merges_new_round(token, mk):
    a, b = mk(open_=True), mk()
    put_ticket(token, a["id"], [item("Burger", 2)])
    assert move(token, a["id"], b["id"]).status_code == 200
    put_ticket(token, b["id"], [item("Burger", 2), item("Soda", 1, 2.0)])
    c = cards(token, b["id"])
    assert len(c) == 1, f"expected merge into existing new round, got {len(c)}"
    q = {i["product_name"]: i["quantity"] for i in c[0]["items"]}
    assert q == {"Burger": 2, "Soda": 1}
    assert c[0]["customer_name"] == f"Mesa {b['number']}"


def test_after_move_preparing_round_new_round_no_dup(token, mk):
    a, b = mk(open_=True), mk()
    put_ticket(token, a["id"], [item("Burger", 2)])
    c = cards(token, a["id"])[0]
    requests.put(f"{BASE_URL}/api/orders/{c['id']}/kds-status", headers=H(token), json={"kds_status": "preparing"})
    assert move(token, a["id"], b["id"]).status_code == 200
    put_ticket(token, b["id"], [item("Burger", 2), item("Fries", 1, 3.0)])
    cs = sorted(cards(token, b["id"]), key=lambda x: x["round"])
    assert len(cs) == 2 and cs[1]["round"] == 2
    q = {i["product_name"]: i["quantity"] for i in cs[1]["items"]}
    assert q == {"Fries": 1}, q
    assert cs[1]["customer_name"] == f"Mesa {b['number']}" and cs[1]["table_number"] == b["number"]


def test_after_move_checkout_no_duplicate_kds(token, mk):
    a, b = mk(open_=True), mk()
    items = [item("Burger", 2)]
    put_ticket(token, a["id"], items)
    assert move(token, a["id"], b["id"]).status_code == 200
    order = {"customer_name": "TEST_Mesa", "items": items, "subtotal": 10.0, "tip": 0, "total": 10.0,
             "payment_method": "card", "table_id": b["id"], "table_number": b["number"]}
    r = requests.post(f"{BASE_URL}/api/orders", headers=H(token), json=order)
    assert r.status_code == 200, r.text
    o = r.json()
    assert o["kds_status"] == "completed"
    assert len(cards(token, b["id"])) == 1
    assert get_table(token, b["id"])["status"] == "billed"
    assert get_table(token, a["id"])["status"] == "free"


def test_put_ticket_on_old_source_after_move_409(token, mk):
    a, b = mk(open_=True), mk()
    put_ticket(token, a["id"], [item("Burger", 1)])
    move(token, a["id"], b["id"])
    assert put_ticket(token, a["id"], [item("Burger", 3)]).status_code == 409
    assert cards(token, a["id"]) == []


# --- Times
def test_open_sets_opened_at_utc_and_no_last_order(token, mk):
    a = mk(open_=True)
    t = get_table(token, a["id"])
    assert t.get("last_order_at") is None
    delta = abs((datetime.now(timezone.utc) - parse_utc(t["opened_at"])).total_seconds())
    assert delta < 120, f"opened_at off by {delta}s (tz issue?) value={t['opened_at']}"


def test_last_order_at_only_when_items_sent(token, mk):
    a = mk(open_=True)
    put_ticket(token, a["id"], [])
    assert get_table(token, a["id"]).get("last_order_at") is None
    put_ticket(token, a["id"], [item("Burger", 1)])
    t1 = get_table(token, a["id"])["last_order_at"]
    assert t1 and abs((datetime.now(timezone.utc) - parse_utc(t1)).total_seconds()) < 120
    # re-save same -> unchanged
    put_ticket(token, a["id"], [item("Burger", 1)])
    assert get_table(token, a["id"])["last_order_at"] == t1
    # removal -> unchanged
    put_ticket(token, a["id"], [])
    assert get_table(token, a["id"])["last_order_at"] == t1
    # add new -> updated
    put_ticket(token, a["id"], [item("Taco", 1)])
    t2 = get_table(token, a["id"])["last_order_at"]
    assert parse_utc(t2) > parse_utc(t1)


def test_close_resets_last_order_at(token, mk):
    a = mk(open_=True)
    put_ticket(token, a["id"], [item("Burger", 1)])
    for c in cards(token, a["id"]):
        requests.put(f"{BASE_URL}/api/orders/{c['id']}/kds-status", headers=H(token), json={"kds_status": "completed"})
    requests.put(f"{BASE_URL}/api/tables/{a['id']}/close", headers=H(token))
    t = get_table(token, a["id"])
    assert t.get("last_order_at") is None and t.get("opened_at") is None


# --- WS
def test_ws_table_moved_and_kitchen_updated(token, mk):
    a, b = mk(open_=True), mk()

    async def run():
        async with websockets.connect(f"{WS_BASE}?token={token}") as ws:
            await asyncio.sleep(0.5)
            await asyncio.get_event_loop().run_in_executor(None, move, token, a["id"], b["id"])
            seen, payload = set(), None
            try:
                while not {"table.moved", "kitchen.updated"} <= seen:
                    msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=6))
                    typ = msg.get("type") or msg.get("event")
                    seen.add(typ)
                    if typ == "table.moved":
                        payload = msg
            except asyncio.TimeoutError:
                pass
            return seen, payload
    seen, payload = asyncio.run(run())
    assert {"table.moved", "kitchen.updated"} <= seen, seen
    assert json.dumps(payload).find(b["id"]) >= 0
