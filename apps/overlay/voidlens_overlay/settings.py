"""本地设置：目前只有一个开关——内存读取是否允许。

为什么单独做一个开关：如果 DE、社区或你自己要求「别再碰游戏进程」，
必须有一个**改完立刻生效、不依赖重编译**的关闸。关掉之后
``--account`` / ``--account-local`` / ``--account-probe`` 全部拒绝运行，
不是「提示一下继续跑」。

优先级：环境变量 ``VOIDLENS_NO_MEMORY=1`` > 设置文件 > 默认（开启）。
设置文件损坏时**失败关闭**（当作禁用），宁可少一个功能，不要误碰进程。
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ENV_DISABLE = "VOIDLENS_NO_MEMORY"
SETTINGS_VERSION = 1


def settings_path() -> Path:
    if sys.platform == "win32":
        base = os.environ.get("APPDATA") or str(Path.home() / "AppData" / "Roaming")
        return Path(base) / "VoidLens" / "settings.json"
    base = os.environ.get("XDG_CONFIG_HOME") or str(Path.home() / ".config")
    return Path(base) / "voidlens" / "settings.json"


def load(path: Path | None = None) -> dict:
    target = Path(path) if path else settings_path()
    try:
        raw = json.loads(target.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    except (OSError, ValueError):
        return {"memory_read": False, "_corrupt": True}
    return raw if isinstance(raw, dict) else {"memory_read": False, "_corrupt": True}


def save(data: dict, path: Path | None = None) -> Path:
    target = Path(path) if path else settings_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    payload = dict(data)
    payload.setdefault("version", SETTINGS_VERSION)
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(target)
    return target


def memory_read_enabled(path: Path | None = None) -> bool:
    if os.environ.get(ENV_DISABLE, "").strip() in {"1", "true", "yes", "on"}:
        return False
    data = load(path)
    if data.get("_corrupt"):
        return False
    return bool(data.get("memory_read", True))


def set_memory_read(enabled: bool, path: Path | None = None) -> Path:
    data = load(path)
    data.pop("_corrupt", None)
    data["memory_read"] = bool(enabled)
    return save(data, path)


def reason_disabled() -> str:
    if os.environ.get(ENV_DISABLE, "").strip():
        return f"环境变量 {ENV_DISABLE} 已设置"
    return "本机设置里已关闭内存读取"
