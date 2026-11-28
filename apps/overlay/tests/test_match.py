from voidlens_overlay.index import Item
from voidlens_overlay.match import (
    confidence_of,
    levenshtein,
    match_ocr,
    normalize_ocr_text,
    pick_rewards,
    similarity,
)

ITEMS = [
    Item("mesa_prime_set", "Mesa Prime 一套", "Mesa Prime Set"),
    Item("mesa_prime_chassis_blueprint", "Mesa Prime 机体 蓝图", "Mesa Prime Chassis Blueprint"),
    Item("axi_a1_relic", "后纪 A1 遗物", "Axi A1 Relic"),
    Item("forma_blueprint", "Forma 蓝图", "Forma Blueprint"),
]


def test_normalize_ocr_text_drops_noise():
    assert normalize_ocr_text(" Mesa Prime 机体 蓝图。 ") == "mesaprime机体蓝图"
    assert normalize_ocr_text("后纪·A1 遗物 |") == "后纪a1遗物"


def test_levenshtein_and_similarity_bounds():
    assert levenshtein("abc", "abc") == 0
    assert levenshtein("abc", "abd") == 1
    assert similarity("mesaprime", "mesaprime") == 1.0
    assert 0.0 <= similarity("mesaprime", "mesaprim") <= 1.0


def test_exact_ocr_hit_is_high_confidence():
    matches = match_ocr("Mesa Prime 机体 蓝图", ITEMS)
    assert matches[0].item.slug == "mesa_prime_chassis_blueprint"
    assert matches[0].confidence == "high"
    assert matches[0].truncated is False


def test_ocr_noise_still_matches():
    matches = match_ocr("Mesa Prime 机体 蓝图 .", ITEMS)
    assert matches[0].item.slug == "mesa_prime_chassis_blueprint"
    assert matches[0].confidence in ("high", "medium")


def test_truncated_name_capped_at_medium():
    matches = match_ocr("Mesa Prime 机体", ITEMS)
    assert matches[0].item.slug == "mesa_prime_chassis_blueprint"
    assert matches[0].truncated is True
    assert matches[0].confidence == "medium"


def test_unknown_text_is_low_confidence():
    matches = match_ocr("完全不相干的界面文字", ITEMS)
    assert matches == []


def test_confidence_thresholds():
    assert confidence_of(0.95) == "high"
    assert confidence_of(0.75) == "medium"
    assert confidence_of(0.3) == "low"


def test_pick_rewards_dedupes_and_limits():
    lines = [
        "Mesa Prime 机体 蓝图",
        "Mesa Prime 机体 蓝图",
        "后纪 A1 遗物",
        "Forma 蓝图",
        "完全不相干的界面文字",
        "聊天：WTS 便宜出",
    ]
    rewards = pick_rewards(lines, ITEMS, max_rewards=4)
    slugs = [match.item.slug for match in rewards]
    assert len(slugs) == len(set(slugs))
    assert len(slugs) <= 4
    assert "mesa_prime_chassis_blueprint" in slugs
