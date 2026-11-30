"""风险告知的纯逻辑测试：记录、版本、文本指纹、撤回。"""

from __future__ import annotations

import time

import pytest

from voidlens_overlay import consent


def test_accept_then_load_roundtrip(tmp_path):
    path = tmp_path / "consent.json"
    record = consent.accept(path=path, now=1_760_000_000.0)
    assert record.version == consent.AGREEMENT_VERSION
    again = consent.load(path)
    assert again is not None
    assert consent.is_effective(again)
    assert again.accepted_at == pytest.approx(1_760_000_000.0)


def test_missing_record_is_not_effective(tmp_path):
    assert consent.load(tmp_path / "nope.json") is None
    assert not consent.is_effective(None)


def test_version_bump_invalidates(tmp_path):
    path = tmp_path / "consent.json"
    older = consent.accept(path=path)
    assert not consent.is_effective(older, expected_version="0.9")


def test_text_change_invalidates(tmp_path):
    record = consent.accept(path=tmp_path / "consent.json")
    assert not consent.is_effective(record, expected_digest=consent.agreement_digest("别的文本"))


def test_revoke_removes_file(tmp_path):
    path = tmp_path / "consent.json"
    consent.accept(path=path)
    assert consent.revoke(path) is True
    assert consent.load(path) is None
    assert consent.revoke(path) is False


def test_corrupt_record_raises(tmp_path):
    path = tmp_path / "consent.json"
    path.write_text("{not json", encoding="utf-8")
    with pytest.raises(consent.ConsentError):
        consent.load(path)


def test_agreement_text_covers_red_lines():
    text = consent.AGREEMENT_TEXT
    for keyword in ("不写游戏内存", "不模拟键鼠", "不注入", "不落盘", "灰色地带", "撤回"):
        assert keyword in text, keyword
    assert "零风险" not in text.replace("无法承诺「零风险」", "")


def test_digest_is_stable():
    assert consent.agreement_digest() == consent.agreement_digest()
    assert consent.agreement_digest() != consent.agreement_digest(consent.AGREEMENT_TEXT + "改")
    assert len(consent.agreement_digest()) == 64


def test_consent_path_is_local_config():
    path = str(consent.consent_path())
    assert "VoidLens" in path or "voidlens" in path
    assert ".warframe" not in path.lower()


def test_accepted_on_is_readable():
    record = consent.ConsentRecord("1.0", time.time(), consent.agreement_digest())
    assert len(record.accepted_on()) == 16
