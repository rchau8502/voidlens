"""warframe.market 只读价格：卖单最低价、P25、中位价与在线卖家数。

只调 GET /v2/orders/item/{slug}，限速 2 req/s，短缓存 60 秒，符合 WM 的第三方使用规则。
"""

from __future__ import annotations

import json
import math
import threading
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone

BASE_URL = "https://api.warframe.market/v2"
USER_AGENT = "voidlens-overlay/0.1 (+https://github.com/rchau8502/voidlens)"
ACTIVE_HOURS = 48


@dataclass(frozen=True)
class Price:
    min_price: int | None
    p25: int | None
    median: int | None
    count: int
    online: int
    fetched_at: float


class _TokenBucket:
    def __init__(self, capacity: int = 4, per_second: float = 2.0):
        self.capacity = capacity
        self.per_second = per_second
        self.tokens = float(capacity)
        self.updated = time.monotonic()
        self._lock = threading.Lock()

    def take(self) -> None:
        with self._lock:
            now = time.monotonic()
            self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.per_second)
            self.updated = now
            if self.tokens < 1:
                wait = (1 - self.tokens) / self.per_second
                time.sleep(wait)
                self.tokens = 0.0
                self.updated = time.monotonic()
            else:
                self.tokens -= 1


def percentile(sorted_values: list[int], ratio: float) -> int:
    """线性插值分位，与 packages/core 的 percentile 一致。"""
    if not sorted_values:
        raise ValueError("empty")
    if len(sorted_values) == 1:
        return sorted_values[0]
    position = (len(sorted_values) - 1) * ratio
    lower = math.floor(position)
    upper = math.ceil(position)
    if lower == upper:
        return sorted_values[lower]
    weight = position - lower
    return round(sorted_values[lower] * (1 - weight) + sorted_values[upper] * weight)


def _parse_time(value: str | None) -> float | None:
    if not value:
        return None
    text = value.replace("Z", "+00:00")
    try:
        return datetime.fromisoformat(text).timestamp()
    except ValueError:
        return None


def summarize_orders(orders: list[dict], now: float | None = None) -> Price:
    now = time.time() if now is None else now
    sell_prices: list[int] = []
    online = 0
    for order in orders:
        if order.get("type") != "sell" or not order.get("visible", True):
            continue
        last_seen = _parse_time((order.get("user") or {}).get("lastSeen"))
        if last_seen is not None and (now - last_seen) > ACTIVE_HOURS * 3600:
            continue
        platinum = order.get("platinum")
        if not isinstance(platinum, (int, float)) or platinum <= 0:
            continue
        sell_prices.append(int(platinum))
        status = ((order.get("user") or {}).get("status") or "").lower()
        if status in ("ingame", "online"):
            online += 1
    if not sell_prices:
        return Price(None, None, None, 0, 0, now)
    sell_prices.sort()
    return Price(
        min_price=sell_prices[0],
        p25=percentile(sell_prices, 0.25),
        median=percentile(sell_prices, 0.5),
        count=len(sell_prices),
        online=online,
        fetched_at=now,
    )


class WfmPricing:
    def __init__(
        self,
        base_url: str = BASE_URL,
        user_agent: str = USER_AGENT,
        cache_ttl: float = 60.0,
        opener=urllib.request.urlopen,
        bucket: _TokenBucket | None = None,
    ):
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        self.cache_ttl = cache_ttl
        self._opener = opener
        self._bucket = bucket or _TokenBucket()
        self._cache: dict[str, tuple[float, Price]] = {}
        self._lock = threading.Lock()

    def _fetch_orders(self, slug: str) -> list[dict]:
        self._bucket.take()
        url = f"{self.base_url}/orders/item/{urllib.parse.quote(slug)}"
        request = urllib.request.Request(
            url,
            headers={
                "User-Agent": self.user_agent,
                "Accept": "application/json",
                "Language": "zh-hans",
                "Platform": "pc",
            },
        )
        with self._opener(request, timeout=15) as response:
            payload = json.loads(response.read().decode("utf-8"))
        data = payload.get("data", payload)
        return data if isinstance(data, list) else []

    def prices(self, slug: str, use_cache: bool = True) -> Price:
        now = time.time()
        with self._lock:
            cached = self._cache.get(slug)
            if use_cache and cached and now - cached[0] < self.cache_ttl:
                return cached[1]
        price = summarize_orders(self._fetch_orders(slug))
        with self._lock:
            self._cache[slug] = (time.time(), price)
        return price
