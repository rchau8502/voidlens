"""护栏测试：代码里一旦出现「写内存 / 注入 / 模拟输入」或新的域名，CI 就红。

这是「尽量不让用户被 DE 处罚」这一承诺的技术兜底——不是文档，是可执行的断言。
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

OVERLAY = Path(__file__).resolve().parents[1] / "voidlens_overlay"
SOURCES = sorted(p for p in OVERLAY.glob("*.py"))

# 这些 API 一旦出现，就意味着越过了「只读」边界。
FORBIDDEN_APIS = [
    "WriteProcessMemory",
    "VirtualAllocEx",
    "VirtualProtectEx",
    "CreateRemoteThread",
    "SetWindowsHookEx",
    "SendInput",
    "keybd_event",
    "mouse_event",
    "pyautogui",
    "PostMessage",
    "SendMessage",
    "NtCreateThreadEx",
    "SetThreadContext",
    "QueueUserAPC",
]

# 允许的对外域名：价格站 + DE 自己的两个端点在用；其余一律算越界。
ALLOWED_HOSTS = {
    "api.warframe.market",
    "warframe.market",
    "api.warframe.com",
    "mobile.warframe.com",
    "github.com",  # 仅出现在注释里的政策链接
    "voidlens.vercel.app",  # 桌面壳加载的就是本项目自己的网页
    "localhost",  # --local 调试用
}

URL_RE = re.compile(r"https?://([A-Za-z0-9.\-]+)")


def test_overlay_sources_exist():
    assert len(SOURCES) >= 8


@pytest.mark.parametrize("api", FORBIDDEN_APIS)
def test_no_write_or_inject_or_input_apis(api):
    hits = [p.name for p in SOURCES if api.lower() in p.read_text(encoding="utf-8").lower()]
    assert not hits, f"{api} 出现在 {hits}：这越过了只读边界"


def test_game_process_is_opened_read_only():
    text = (OVERLAY / "warframe_memory.py").read_text(encoding="utf-8")
    assert "PROCESS_VM_READ" in text
    # PROCESS_ALL_ACCESS = 0x1F0FFF；不该出现
    assert "0x1F0FFF" not in text.upper()
    assert "PROCESS_VM_WRITE" not in text


def test_no_network_hosts_outside_allowlist():
    offenders: list[str] = []
    for path in SOURCES:
        for host in URL_RE.findall(path.read_text(encoding="utf-8")):
            if host.lower() not in ALLOWED_HOSTS:
                offenders.append(f"{path.name} -> {host}")
    assert not offenders, offenders


def test_credentials_are_redacted_before_logging():
    shared = (OVERLAY / "account.py").read_text(encoding="utf-8")
    assert "def redact(" in shared
    memory = (OVERLAY / "warframe_memory.py").read_text(encoding="utf-8")
    assert "redact(" in memory
