import json
import time

from voidlens_overlay.pricing import Price, WfmPricing, percentile, summarize_orders


class FakeResponse:
    def __init__(self, payload):
        self._payload = json.dumps(payload).encode("utf-8")

    def read(self):
        return self._payload

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def order(platinum, status="ingame", hours_ago=0.5, type_="sell", visible=True):
    last_seen = time.gmtime(time.time() - hours_ago * 3600)
    stamp = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", last_seen)
    return {
        "type": type_,
        "platinum": platinum,
        "visible": visible,
        "user": {"status": status, "lastSeen": stamp},
    }


def test_percentile_matches_linear_interpolation():
    values = [10, 20, 30, 40]
    assert percentile(values, 0.5) == 25
    assert percentile(values, 0.25) == 18
    assert percentile([7], 0.5) == 7


def test_summarize_filters_buy_orders_invisible_and_stale():
    orders = [
        order(10, "ingame"),
        order(20, "online"),
        order(30, "offline"),
        order(40, "ingame"),
        order(5, "ingame", type_="buy"),
        order(6, "ingame", visible=False),
        order(7, "ingame", hours_ago=72),
    ]
    price = summarize_orders(orders)
    assert price.min_price == 10
    assert price.count == 4
    assert price.online == 3
    assert price.median == 25


def test_empty_orders_yield_empty_price():
    price = summarize_orders([])
    assert price == Price(None, None, None, 0, 0, price.fetched_at)


def test_client_parses_payload_and_caches():
    calls = []

    def opener(request, timeout=15):
        calls.append(request.full_url)
        return FakeResponse({"data": [order(12), order(24)]})

    client = WfmPricing(opener=opener)
    first = client.prices("mesa_prime_set")
    second = client.prices("mesa_prime_set")

    assert first.min_price == 12
    assert first.count == 2
    assert second == first
    assert len(calls) == 1
    assert client.cache_ttl == 60
