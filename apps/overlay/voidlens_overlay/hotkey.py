"""全局热键（RegisterHotKey），默认 Ctrl+Alt+R。"""

from __future__ import annotations

import ctypes
import threading
from ctypes import wintypes

MOD_ALT = 0x0001
MOD_CONTROL = 0x0002
MOD_SHIFT = 0x0004
MOD_NOREPEAT = 0x4000
WM_HOTKEY = 0x0312
WM_QUIT = 0x0012

_MODIFIERS = {"ctrl": MOD_CONTROL, "control": MOD_CONTROL, "alt": MOD_ALT, "shift": MOD_SHIFT}


def parse_hotkey(spec: str) -> tuple[int, int]:
    """'ctrl+alt+r' -> (modifier mask, virtual key)。"""
    parts = [part.strip().lower() for part in spec.split("+") if part.strip()]
    if not parts:
        raise ValueError("empty hotkey")
    key = parts[-1]
    modifiers = MOD_NOREPEAT
    for part in parts[:-1]:
        if part not in _MODIFIERS:
            raise ValueError(f"unknown modifier: {part}")
        modifiers |= _MODIFIERS[part]
    if len(key) == 1 and key.isalpha():
        virtual_key = ord(key.upper())
    elif key.startswith("f") and key[1:].isdigit():
        virtual_key = 0x6F + int(key[1:])
    else:
        raise ValueError(f"unsupported key: {key}")
    return modifiers, virtual_key


class HotkeyListener:
    """在独立线程里跑消息循环；命中热键时回调。"""

    def __init__(self, spec: str, callback):
        self.modifiers, self.virtual_key = parse_hotkey(spec)
        self.callback = callback
        self._thread: threading.Thread | None = None
        self._thread_id: int | None = None
        self._ready = threading.Event()
        self._error: Exception | None = None

    def start(self, timeout: float = 3.0) -> None:
        self._thread = threading.Thread(target=self._run, name="hotkey", daemon=True)
        self._thread.start()
        self._ready.wait(timeout)
        if self._error:
            raise self._error

    def _run(self) -> None:
        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        self._thread_id = kernel32.GetCurrentThreadId()
        if not user32.RegisterHotKey(None, 1, self.modifiers, self.virtual_key):
            self._error = RuntimeError("热键注册失败（可能被其他程序占用）")
            self._ready.set()
            return
        self._ready.set()
        try:
            message = wintypes.MSG()
            while user32.GetMessageW(ctypes.byref(message), None, 0, 0) > 0:
                if message.message == WM_HOTKEY:
                    try:
                        self.callback()
                    except Exception:  # noqa: BLE001 - 回调里不抛
                        pass
        finally:
            user32.UnregisterHotKey(None, 1)

    def stop(self) -> None:
        if self._thread_id:
            ctypes.windll.user32.PostThreadMessageW(self._thread_id, WM_QUIT, 0, 0)
        if self._thread:
            self._thread.join(timeout=2.0)
