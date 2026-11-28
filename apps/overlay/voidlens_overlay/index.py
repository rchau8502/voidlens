"""VoidLens 物品索引：中文优先的名称检索。

口径与 packages/core/src/data/index.ts 一致：
精确 100，中文前缀 90，英文前缀 80，slug 前缀 70，中文包含 60，英文包含 50，slug 包含 40。
"""

from __future__ import annotations

import json
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path

NOISE = "·•・._-—–.,:;'\"`!?()[]{}<>/\\|*#%&+=~^"


def normalize_name(raw: str) -> str:
    """NFKC + casefold，去空白与分隔符，保留中英文与数字。"""
    if not raw:
        return ""
    text = unicodedata.normalize("NFKC", raw).casefold()
    return "".join(
        ch for ch in text if not ch.isspace() and ch not in NOISE
    )


@dataclass(frozen=True)
class Item:
    slug: str
    zh: str
    en: str
    game_ref: str | None = None

    @property
    def display(self) -> str:
        return self.zh or self.en or self.slug


def score_item(item: Item, query: str) -> int:
    """0 表示不匹配。query 需先 normalize。"""
    if not query:
        return 0
    zh = normalize_name(item.zh)
    en = normalize_name(item.en)
    slug = normalize_name(item.slug)

    if query == zh or query == en or query == slug:
        return 100
    if zh and zh.startswith(query):
        return 90
    if en and en.startswith(query):
        return 80
    if slug and slug.startswith(query):
        return 70
    if zh and query in zh:
        return 60
    if en and query in en:
        return 50
    if slug and query in slug:
        return 40
    return 0


class ItemIndex:
    def __init__(self, items: list[Item]):
        self.items = items
        self.by_slug = {item.slug: item for item in items}

    @classmethod
    def load(cls, path: str | Path | None = None) -> "ItemIndex":
        data_path = Path(path) if path else default_data_path()
        payload = json.loads(data_path.read_text(encoding="utf-8"))
        raw_items = payload.get("items", payload)
        items = [
            Item(
                slug=entry["s"],
                zh=entry.get("z", ""),
                en=entry.get("e", ""),
                game_ref=entry.get("g"),
            )
            for entry in raw_items
        ]
        return cls(items)

    def get(self, slug: str) -> Item | None:
        return self.by_slug.get(slug)

    def search(self, query: str, limit: int = 20) -> list[Item]:
        q = normalize_name(query)
        if not q:
            return []
        scored: list[tuple[int, Item]] = []
        for item in self.items:
            score = score_item(item, q)
            if score:
                scored.append((score, item))
        scored.sort(key=lambda pair: (-pair[0], len(pair[1].display), pair[1].display))
        return [item for _, item in scored[:limit]]


def default_data_path() -> Path:
    """开发态读 apps/overlay/data，PyInstaller 冻结态读临时解包目录。"""
    frozen_root = getattr(sys, "_MEIPASS", None)
    if frozen_root:
        return Path(frozen_root) / "data" / "items.json"
    return Path(__file__).resolve().parent.parent / "data" / "items.json"
