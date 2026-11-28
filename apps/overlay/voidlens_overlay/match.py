"""OCR 文本 → 物品的模糊匹配。

遵循 packages/core/src/ocr/match.ts 的口径：编辑距离 + bigram Dice 加权，
置信度分 high/medium，名字被截断时最高只给 medium，宁可「未识别」也不猜。
"""

from __future__ import annotations

import math
import unicodedata
from dataclasses import dataclass

from .index import Item, normalize_name

HIGH = 0.88
MEDIUM = 0.7


def normalize_ocr_text(raw: str) -> str:
    """NFKC + casefold，去掉空白与 OCR 常带进来的噪声符号。"""
    if not raw:
        return ""
    text = unicodedata.normalize("NFKC", raw).casefold()
    cleaned = []
    for ch in text:
        if ch.isspace():
            continue
        if ch.isalnum() or "\u4e00" <= ch <= "\u9fff":
            cleaned.append(ch)
    return "".join(cleaned)


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    if len(a) < len(b):
        a, b = b, a
    previous = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        current = [i]
        for j, cb in enumerate(b, start=1):
            insert = current[j - 1] + 1
            delete = previous[j] + 1
            replace = previous[j - 1] + (ca != cb)
            current.append(min(insert, delete, replace))
        previous = current
    return previous[-1]


def _bigrams(text: str) -> set[str]:
    if len(text) < 2:
        return {text} if text else set()
    return {text[i : i + 2] for i in range(len(text) - 1)}


def dice_coefficient(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    left, right = _bigrams(a), _bigrams(b)
    if not left or not right:
        return 0.0
    overlap = len(left & right)
    return 2 * overlap / (len(left) + len(right))


def similarity(a: str, b: str) -> float:
    """0.65 * 编辑距离相似度 + 0.35 * bigram Dice；短名互相包含给 0.85。"""
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    distance = levenshtein(a, b)
    edit = 1 - distance / max(len(a), len(b))
    dice = dice_coefficient(a, b)
    score = 0.65 * edit + 0.35 * dice
    shorter, longer = (a, b) if len(a) <= len(b) else (b, a)
    if len(shorter) >= 3 and shorter in longer:
        score = max(score, 0.85)
    return score


@dataclass(frozen=True)
class Match:
    item: Item
    score: float
    confidence: str  # high | medium | low
    truncated: bool
    matched_name: str


def confidence_of(score: float) -> str:
    if score >= HIGH:
        return "high"
    if score >= MEDIUM:
        return "medium"
    return "low"


def _cap_confidence(level: str) -> str:
    return "medium" if level == "high" else level


def match_ocr(raw: str, items: list[Item], limit: int = 3) -> list[Match]:
    query = normalize_ocr_text(raw)
    if len(query) < 2:
        return []

    best: dict[str, Match] = {}
    for item in items:
        best_score = 0.0
        best_name = ""
        truncated = False
        for name in (item.zh, item.en, item.slug):
            normalized = normalize_name(name)
            if len(normalized) < 2:
                continue
            score = similarity(query, normalized)
            if score > best_score:
                best_score = score
                best_name = name
                # 名字被截断：OCR 只拿到前一小段，且确实是该名字的前缀
                truncated = (
                    len(query) >= 3
                    and len(query) < len(normalized)
                    and normalized.startswith(query)
                )
        if best_score >= 0.5:
            best[item.slug] = Match(
                item=item,
                score=best_score,
                confidence=_cap_confidence(confidence_of(best_score)) if truncated else confidence_of(best_score),
                truncated=truncated,
                matched_name=best_name,
            )

    ranked = sorted(best.values(), key=lambda m: (-m.score, len(m.item.display), m.item.display))
    return ranked[:limit]


def pick_rewards(raw_lines: list[str], items: list[Item], max_rewards: int = 4) -> list[Match]:
    """从一屏 OCR 行里挑出最多 4 个奖励候选，按分数与去重。"""
    seen: dict[str, Match] = {}
    for line in raw_lines:
        candidates = [m for m in match_ocr(line, items, limit=2) if m.confidence != "low"]
        if not candidates:
            continue
        best = candidates[0]
        for match in candidates:
            # 同一行只额外接受与最佳候选接近的第二个结果，避免相邻遗物被误当奖励。
            if match.item.slug != best.item.slug and match.score < best.score - 0.03:
                continue
            current = seen.get(match.item.slug)
            if current is None or match.score > current.score:
                seen[match.item.slug] = match
    ranked = sorted(seen.values(), key=lambda m: (-m.score, len(m.item.display), m.item.display))
    return ranked[:max_rewards]
