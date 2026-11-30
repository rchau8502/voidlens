"""账号同步的纯逻辑测试：票据扫描、快照解析、拥有/精通判定、日志脱敏。

进程读取（warframe_memory）依赖 Windows，这里不测；协议层全部可测。
"""

from __future__ import annotations

import pytest

from voidlens_overlay import account


def _blob(*parts: bytes) -> bytes:
    return b"\x00" * 32 + b"".join(parts) + b"\x00" * 32


def test_scan_finds_tuple_after_noise():
    raw = _blob(b"some log line ", b"?accountId=5f2a1b9c4d3e8f7a6b5c4d3e&nonce=1712345678", b" trailing")
    found = account.scan_auth_tuple(raw)
    assert found is not None
    assert found.account_id == "5f2a1b9c4d3e8f7a6b5c4d3e"
    assert found.nonce == "1712345678"


def test_scan_accepts_urlencoded_variants():
    raw = _blob(b"https://api.warframe.com/api/inventory.php?accountId=0123456789abcdef01234567&nonce=42")
    found = account.scan_auth_tuple(raw)
    assert found is not None and found.nonce == "42"


def test_scan_rejects_bad_ids():
    assert account.scan_auth_tuple(b"accountId=xyz&nonce=1") is None
    assert account.scan_auth_tuple(b"accountId=0123456789abcdef0123456&nonce=1") is None  # 23 位
    assert account.scan_auth_tuple(b"accountId=0123456789abcdef01234567&nonce=abc") is None
    assert account.scan_auth_tuple(b"") is None


def test_auth_repr_never_leaks_values():
    auth = account.AuthTuple("0123456789abcdef01234567", "998877")
    for text in (repr(auth), str(auth), f"{auth}"):
        assert "998877" not in text
        assert "0123456789abcdef01234567" not in text


SNAPSHOT = {
    "Suits": [{"ItemType": "/Lotus/Powersuits/Trinity/TrinityPrime", "XP": 900000}],
    "LongGuns": [
        {"ItemType": "/Lotus/Weapons/Tenno/Rifle/RubicoPrime", "XP": 12000},
    ],
    "MiscItems": [
        {"ItemType": "/Lotus/Types/Recipes/Weapons/RubicoPrimeBlueprint", "ItemCount": 3},
        {"ItemType": "/Lotus/Types/Items/MiscItems/OrokinCell", "ItemCount": 120},
    ],
    "PendingRecipes": [{"ItemType": "/Lotus/Types/Recipes/Weapons/AtlasPrimeNeuropticsBlueprint"}],
    "XPInfo": [
        {"ItemType": "/Lotus/Powersuits/Trinity/TrinityPrime", "XP": 900000},
        {"ItemType": "/Lotus/Weapons/Tenno/Rifle/RubicoPrime", "XP": 12000},
    ],
}


def test_parse_inventory_collects_equipment_misc_and_recipes():
    ownership = account.parse_inventory(SNAPSHOT, now=1.0)
    assert len(ownership) >= 5
    assert account.normalize_ref("/Lotus/Powersuits/Trinity/TrinityPrime") in ownership.owned
    assert account.normalize_ref("/Lotus/Types/Recipes/Weapons/AtlasPrimeNeuropticsBlueprint") in ownership.owned
    # 大小写/尾斜杠不影响判定
    assert account.mastery_state(ownership, "/lotus/powersuits/trinity/trinityprime/") == "mastered"
    # 堆叠数量
    assert ownership.counts[account.normalize_ref("/Lotus/Types/Items/MiscItems/OrokinCell")] == 120
    # 经验表
    assert ownership.xp[account.normalize_ref("/Lotus/Weapons/Tenno/Rifle/RubicoPrime")] == 12000


def test_mastery_state_without_snapshot_is_unknown():
    assert account.mastery_state(None, "/Lotus/Powersuits/Trinity/TrinityPrime") == "unknown"
    assert account.mastery_state(None, None) == "unknown"


def test_mastery_state_three_cases():
    ownership = account.parse_inventory(SNAPSHOT, now=1.0)
    assert account.mastery_state(ownership, "/Lotus/Weapons/Tenno/Rifle/RubicoPrime") == "owned"
    assert account.mastery_state(ownership, "/Lotus/Powersuits/Trinity/TrinityPrime") == "mastered"
    assert account.mastery_state(ownership, "/Lotus/Weapons/Tenno/Rifle/BratonPrime") == "missing"


def test_badge_text():
    assert account.badge_text("mastered") == "已精通"
    assert account.badge_text("owned") == "已拥有"
    assert account.badge_text("missing") == "未拥有"
    assert account.badge_text("unknown") == ""


def test_redact_hides_credentials():
    dirty = "失败 accountId=0123456789abcdef01234567&nonce=998877 结束"
    clean = account.redact(dirty)
    assert "0123456789abcdef01234567" not in clean
    assert "998877" not in clean


def test_parse_inventory_rejects_non_object():
    with pytest.raises(account.AccountSyncError):
        account.parse_inventory([])  # type: ignore[arg-type]


BLOB = (
    b'{"Suits": [{"ItemType": "/Lotus/Powersuits/Trinity/TrinityPrime", "XP": 900000}],'
    b' "MiscItems": [{"ItemType": "/Lotus/Types/Items/MiscItems/OrokinCell", "ItemCount": 120}],'
    b' "XPInfo": [], "note": "brace {inside} string with \\"quote\\""}'
)


def test_extract_blob_found_after_noise():
    buffer = b"\x00" * 128 + b"random heap" + b"\x00" * 64 + BLOB + b"\x00" * 32
    payload = account.extract_inventory_blob(buffer)
    assert payload is not None
    assert payload["Suits"][0]["XP"] == 900000
    assert payload["note"] == 'brace {inside} string with "quote"'


def test_extract_blob_skips_unrelated_object():
    buffer = b'{"Other": 1}' + b"\x00" * 16 + BLOB
    payload = account.extract_inventory_blob(buffer)
    assert payload is not None and "Suits" in payload


def test_extract_blob_truncated_returns_none():
    assert account.extract_inventory_blob(BLOB[:-12]) is None


def test_extract_blob_requires_known_keys():
    assert account.extract_inventory_blob(b'{"Suits": [], "Unrelated": true}') is None


def test_extract_blob_accepts_other_anchors():
    blob = b'{"RegularCredits": 42, "Suits": [], "MiscItems": [], "XPInfo": []}'
    assert account.extract_inventory_blob(blob) is not None
    blob2 = b'{"LastInventorySync": "x", "Suits": [], "MiscItems": [], "XPInfo": []}'
    assert account.extract_inventory_blob(blob2) is not None


def test_extract_blob_empty_buffer():
    assert account.extract_inventory_blob(b"") is None
