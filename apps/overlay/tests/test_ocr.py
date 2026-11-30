"""OCR 启动自检的纯逻辑测试（不碰 WinRT，非 Windows 也能跑）。"""

from __future__ import annotations

import pytest

from voidlens_overlay import ocr


@pytest.mark.parametrize(
    "tags,expected",
    [
        (["zh-Hans", "en-US"], True),
        (["zh-Hant"], True),
        (["zh_CN"], True),
        (["ZH-hans-CN"], True),
        (["en-US", "ja-JP"], False),
        ([], False),
    ],
)
def test_chinese_engine_present(tags: list[str], expected: bool) -> None:
    assert ocr.chinese_engine_present(tags) is expected


def test_installed_language_tags_is_list_on_any_platform() -> None:
    tags = ocr.installed_language_tags()
    assert isinstance(tags, list)
    assert all(isinstance(tag, str) for tag in tags)


def test_hints_mention_how_to_install() -> None:
    for hint in (ocr.ocr_language_hint(), ocr.ocr_chinese_missing_hint()):
        assert "光学字符识别" in hint
