"""桌面壳的纯逻辑：地址决策与入口路由（不需要装 pywebview）。"""

from __future__ import annotations

import pytest

from voidlens_overlay import __main__ as entry
from voidlens_overlay.desktop import DEFAULT_URL, LOCAL_URL, panel_url, resolve_url


def test_default_is_production():
    assert resolve_url(env={}) == DEFAULT_URL


def test_local_flag_uses_dev_server():
    assert resolve_url(local=True, env={}) == LOCAL_URL


def test_env_wins_over_local_flag():
    assert resolve_url(local=True, env={"VOIDLENS_URL": "http://127.0.0.1:4000"}) == "http://127.0.0.1:4000"


def test_explicit_wins_over_env():
    url = resolve_url(explicit="https://example.com/x", env={"VOIDLENS_URL": "http://127.0.0.1:4000"})
    assert url == "https://example.com/x"


def test_trailing_slash_is_stripped():
    assert resolve_url(explicit="https://example.com/", env={}) == "https://example.com"


@pytest.mark.parametrize("bad", ["file:///etc/passwd", "javascript:alert(1)", "not-a-url", "ftp://x/y"])
def test_rejects_non_http(bad):
    with pytest.raises(ValueError):
        resolve_url(explicit=bad, env={})


def test_panel_url_keeps_query():
    assert panel_url("https://voidlens.vercel.app") == "https://voidlens.vercel.app?panel=1"
    assert panel_url("http://localhost:3000/?x=1") == "http://localhost:3000/?x=1&panel=1"


def test_route_desktop_by_default():
    assert entry.route([]) == "desktop"
    assert entry.route(["--local", "--panel"]) == "desktop"


@pytest.mark.parametrize("flag", ["--overlay", "--auto", "--account-local", "--memory-status", "--hotkey"])
def test_route_overlay_flags(flag):
    assert entry.route([flag]) == "overlay"
