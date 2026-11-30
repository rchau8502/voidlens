"""Windows 侧：找到 Warframe 进程，只读地扫出登录票据，再向官方端点要账号快照。

红线（本文件就是边界）：
- 只用 OpenProcess(PROCESS_VM_READ) + ReadProcessMemory，不写内存、不注入、不加钩子。
- 票据只用于一次 HTTP 请求，不落盘、不打印；异常信息经过 ``account.redact``。
- 找不到票据、端点没返回 JSON，就明确报「未同步」，不猜。

**未在真实 Windows + 客户端上验证过**：作者本机是 macOS。协议层（正则、解析、
请求）有单测；进程读取这一段需要按 ``docs/account-sync.md`` 的步骤在 Windows 上标定。
"""

from __future__ import annotations

import ctypes
import json
import sys
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass

from .account import (
    AccountSyncError,
    AccountSyncUnavailable,
    AuthTuple,
    Ownership,
    parse_inventory,
    redact,
    scan_auth_tuple,
)

INVENTORY_URL = "https://api.warframe.com/api/inventory.php"
USER_AGENT = "voidlens-overlay/0.1 (+https://github.com/rchau8502/voidlens)"

PROCESS_VM_READ = 0x0010
PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
TH32CS_SNAPPROCESS = 0x00000002

MEM_COMMIT = 0x1000
PAGE_NOACCESS = 0x01
PAGE_GUARD = 0x100
READABLE = 0x02 | 0x04 | 0x08 | 0x20 | 0x40 | 0x80

CHUNK = 4 * 1024 * 1024
OVERLAP = 256
MAX_TOTAL = 2 * 1024 * 1024 * 1024
MAX_REGION = 256 * 1024 * 1024
PROCESS_NAMES = ("warframe.x64.exe", "warframe.exe")


class _MEMORY_BASIC_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("BaseAddress", ctypes.c_void_p),
        ("AllocationBase", ctypes.c_void_p),
        ("AllocationProtect", ctypes.c_ulong),
        ("RegionSize", ctypes.c_size_t),
        ("State", ctypes.c_ulong),
        ("Protect", ctypes.c_ulong),
        ("Type", ctypes.c_ulong),
    ]


class _PROCESSENTRY32W(ctypes.Structure):
    _fields_ = [
        ("dwSize", ctypes.c_ulong),
        ("cntUsage", ctypes.c_ulong),
        ("th32ProcessID", ctypes.c_ulong),
        ("th32DefaultHeapID", ctypes.c_void_p),
        ("th32ModuleID", ctypes.c_ulong),
        ("cntThreads", ctypes.c_ulong),
        ("th32ParentProcessID", ctypes.c_ulong),
        ("pcPriClassBase", ctypes.c_long),
        ("dwFlags", ctypes.c_ulong),
        ("szExeFile", ctypes.c_wchar * 260),
    ]


def _require_windows() -> None:
    if sys.platform != "win32":
        raise AccountSyncUnavailable("账号同步只在 Windows 上可用（需要读游戏进程内存）")


def _kernel32():
    return ctypes.WinDLL("kernel32", use_last_error=True)


def find_warframe_pid() -> int | None:
    """按进程名找游戏主进程（warframe.x64.exe）。"""
    _require_windows()
    kernel32 = _kernel32()
    snap = kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
    if snap in (0, -1):
        return None
    entry = _PROCESSENTRY32W()
    entry.dwSize = ctypes.sizeof(_PROCESSENTRY32W)
    pid = None
    try:
        ok = kernel32.Process32FirstW(snap, ctypes.byref(entry))
        while ok:
            name = (entry.szExeFile or "").lower()
            if name in PROCESS_NAMES:
                pid = int(entry.th32ProcessID)
                break
            ok = kernel32.Process32NextW(snap, ctypes.byref(entry))
    finally:
        kernel32.CloseHandle(snap)
    return pid


@dataclass
class Probe:
    pid: int | None
    regions: int = 0
    bytes_read: int = 0
    found: bool = False

    def describe(self) -> str:
        if not self.pid:
            return "没找到 Warframe 进程（游戏要开着，并且已经登录进游戏）"
        if not self.found:
            return f"扫了 {self.regions} 个内存区 / {self.bytes_read // 1024 // 1024}MB，没找到登录票据"
        return f"找到登录票据（扫了 {self.regions} 个内存区 / {self.bytes_read // 1024 // 1024}MB）"


def _open_game(pid: int):
    kernel32 = _kernel32()
    handle = kernel32.OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
    if not handle:
        raise AccountSyncError("打不开游戏进程（权限不足或进程已退出）")
    return handle


def scan_game_for_auth(pid: int | None = None) -> tuple[AuthTuple | None, Probe]:
    """遍历可读内存找登录票据，返回（票据, 统计）。票据为 None 时统计用于排错。"""
    _require_windows()
    pid = pid or find_warframe_pid()
    probe = Probe(pid=pid)
    if not pid:
        return None, probe

    kernel32 = _kernel32()
    handle = _open_game(pid)
    mbi = _MEMORY_BASIC_INFORMATION()
    address = 0
    total = 0
    try:
        while total < MAX_TOTAL:
            written = kernel32.VirtualQueryEx(handle, ctypes.c_void_p(address), ctypes.byref(mbi), ctypes.sizeof(mbi))
            if not written:
                break
            base = int(mbi.BaseAddress or 0)
            size = int(mbi.RegionSize or 0)
            address = base + max(size, 0x1000)
            if mbi.State != MEM_COMMIT or not size:
                continue
            if mbi.Protect & PAGE_NOACCESS or mbi.Protect & PAGE_GUARD:
                continue
            if not mbi.Protect & READABLE:
                continue
            probe.regions += 1
            limit = min(size, MAX_REGION)
            offset = 0
            carry = b""
            while offset < limit and total < MAX_TOTAL:
                want = min(CHUNK, limit - offset)
                buf = ctypes.create_string_buffer(want)
                read = ctypes.c_size_t(0)
                ok = kernel32.ReadProcessMemory(
                    handle, ctypes.c_void_p(base + offset), buf, want, ctypes.byref(read)
                )
                n = int(read.value)
                if not ok or not n:
                    break
                chunk = buf.raw[:n]
                total += n
                probe.bytes_read = total
                found = scan_auth_tuple(carry + chunk)
                if found:
                    probe.found = True
                    return found, probe
                carry = chunk[-OVERLAP:]
                offset += n
    finally:
        kernel32.CloseHandle(handle)
    return None, probe


def fetch_inventory(auth: AuthTuple, *, timeout: float = 25.0) -> dict:
    """用票据向官方 inventory 端点要一份账号快照。"""
    query = urllib.parse.urlencode({"accountId": auth.account_id, "nonce": auth.nonce})
    request = urllib.request.Request(
        f"{INVENTORY_URL}?{query}",
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read()
            status = getattr(response, "status", 200)
    except Exception as exc:  # noqa: BLE001 - 统一收敛成可展示的错误
        raise AccountSyncError(redact(f"账号端点请求失败：{exc}")) from None
    if status != 200 or not raw:
        raise AccountSyncError(f"账号端点没有返回数据（HTTP {status}）")
    try:
        payload = json.loads(raw.decode("utf-8", "replace"))
    except ValueError:
        raise AccountSyncError("账号端点返回的不是 JSON（票据可能过期）") from None
    return payload


def sync(*, timeout: float = 25.0) -> Ownership:
    """一站式：找进程 → 扫票据 → 拉快照 → 解析。"""
    auth, probe = scan_game_for_auth()
    if not auth:
        raise AccountSyncError(probe.describe())
    payload = fetch_inventory(auth, timeout=timeout)
    ownership = parse_inventory(payload, now=time.time())
    ownership.source = "api"
    return ownership


def probe_only() -> Probe:
    """只做诊断：扫一遍，报告能不能找到票据（不请求端点、不打印票据）。"""
    _, probe = scan_game_for_auth()
    return probe
