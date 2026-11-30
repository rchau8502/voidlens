"""内存读取关闸的测试：默认开、可关、环境变量优先、坏文件失败关闭。"""

from __future__ import annotations

import pytest

from voidlens_overlay import settings, warframe_memory
from voidlens_overlay.account import AccountSyncUnavailable


def test_default_enabled(tmp_path):
    assert settings.memory_read_enabled(tmp_path / "none.json") is True


def test_disable_and_enable_roundtrip(tmp_path):
    path = tmp_path / "settings.json"
    settings.set_memory_read(False, path)
    assert settings.memory_read_enabled(path) is False
    settings.set_memory_read(True, path)
    assert settings.memory_read_enabled(path) is True


def test_env_var_wins(tmp_path, monkeypatch):
    path = tmp_path / "settings.json"
    settings.set_memory_read(True, path)
    monkeypatch.setenv(settings.ENV_DISABLE, "1")
    assert settings.memory_read_enabled(path) is False


def test_corrupt_settings_fail_closed(tmp_path):
    path = tmp_path / "settings.json"
    path.write_text("{broken", encoding="utf-8")
    assert settings.memory_read_enabled(path) is False


def test_version_is_written(tmp_path):
    path = tmp_path / "settings.json"
    settings.set_memory_read(False, path)
    assert '"version": 1' in path.read_text(encoding="utf-8")


def test_memory_reader_refuses_when_disabled(monkeypatch):
    monkeypatch.setenv(settings.ENV_DISABLE, "1")
    with pytest.raises(AccountSyncUnavailable) as exc:
        warframe_memory.find_warframe_pid()
    assert "内存读取已关闭" in str(exc.value)
