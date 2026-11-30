"""账号同步：把游戏进程里的登录票据换成一份账号快照，用来判断「这张奖励你有没有」。

流程只有三步，全部是只读：

1. 在 Warframe 进程的可读内存里找 ``?accountId=<24 位十六进制>&nonce=<数字>``
   （游戏自己登录时写进去的）。
2. 用这张一次性票据请求 DE 官方 Companion 使用的 inventory 端点，拿回账号快照 JSON。
3. 把快照解析成「已拥有 / 已精通」的集合，给奖励面板打标。

票据只在本进程内存里存在，不落盘、不写日志；异常信息也会先脱敏。
本模块是纯解析层（不依赖 Windows），进程读取在 ``warframe_memory.py``。
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field

# 装备类数组：名字里带这把武器/战甲/守护，说明「拥有」。
EQUIPMENT_KEYS = (
    "Suits",
    "SpaceSuits",
    "MechSuits",
    "LongGuns",
    "Pistols",
    "Melee",
    "SpaceGuns",
    "SpaceMelee",
    "Sentinels",
    "KubrowPets",
    "Cats",
    "MoaPets",
)

# 消耗/堆叠类：蓝图、资源、遗物……ItemCount 表示数量。
MISC_KEYS = ("MiscItems",)

# 制作中/已领取的配方，也算「有这个物品的痕迹」。
RECIPE_KEYS = ("Recipes", "PendingRecipes")

ACCOUNT_ID_RE = re.compile(r"[0-9a-fA-F]{24}")
NONCE_RE = re.compile(r"[0-9]{1,20}")

# 满级所需经验的口径（Warframe 的 XP 曲线，武器 45 万、战甲/守护 90 万）。
_WARFRAME_XP = 900_000
_WEAPON_XP = 450_000


class AccountSyncUnavailable(RuntimeError):
    """当前平台没有账号同步能力（非 Windows）。"""


class AccountSyncError(RuntimeError):
    """找到了游戏进程，但没拿到可用的账号快照。"""


@dataclass(frozen=True)
class AuthTuple:
    """游戏进程里的登录票据。注意：任何日志/异常里都不要出现这两个值。"""

    account_id: str
    nonce: str

    def __repr__(self) -> str:  # pragma: no cover - 只影响调试输出
        return "AuthTuple(account_id=***, nonce=***)"

    __str__ = __repr__


@dataclass
class Ownership:
    """一份账号快照解析出来的「我有什么」。"""

    owned: set[str] = field(default_factory=set)
    xp: dict[str, int] = field(default_factory=dict)
    counts: dict[str, int] = field(default_factory=dict)
    synced_at: float = field(default_factory=time.time)
    source: str = "memory"

    def __len__(self) -> int:
        return len(self.owned)


def normalize_ref(game_ref: str | None) -> str:
    """统一 uniqueName 的大小写与斜杠，便于集合比较。"""
    if not game_ref:
        return ""
    return game_ref.strip().rstrip("/").casefold()


def scan_auth_tuple(buffer: bytes) -> AuthTuple | None:
    """在一段内存里找 ``accountId=<24 hex>`` 紧跟 ``nonce=<数字>`` 的票据。

    只做格式校验，不判断真假；找不到或格式不对返回 None。
    """
    if not buffer:
        return None
    needle = b"accountId="
    start = 0
    while True:
        at = buffer.find(needle, start)
        if at < 0:
            return None
        start = at + 1
        body = buffer[at + len(needle) : at + len(needle) + 96]
        match = ACCOUNT_ID_RE.match(body.decode("ascii", "ignore"))
        if not match:
            continue
        account_id = match.group(0)
        rest = body[match.end() :].decode("ascii", "ignore")
        # 允许 "&nonce=" / "?nonce=" / 直接 "nonce=" 三种写法
        for marker in ("&nonce=", "?nonce=", "nonce="):
            if rest.startswith(marker):
                nonce_match = NONCE_RE.match(rest[len(marker) :])
                if nonce_match:
                    return AuthTuple(account_id=account_id, nonce=nonce_match.group(0))
        continue


def parse_inventory(payload: dict, *, now: float | None = None) -> Ownership:
    """把 inventory 端点返回的账号快照解析成 Ownership。

    字段口径（AlecaFrame / FrameForge / 官方 Companion 共用）：
    Suits/LongGuns/Pistols/Melee/... 每项有 ItemType；MiscItems 另有 ItemCount；
    XPInfo 是 [{ItemType, XP}] 的经验表。
    """
    if not isinstance(payload, dict):
        raise AccountSyncError("账号快照不是 JSON 对象")
    owned: set[str] = set()
    counts: dict[str, int] = {}

    for key in EQUIPMENT_KEYS + RECIPE_KEYS:
        for entry in payload.get(key) or []:
            if isinstance(entry, dict):
                ref = normalize_ref(entry.get("ItemType"))
                if ref:
                    owned.add(ref)

    for key in MISC_KEYS:
        for entry in payload.get(key) or []:
            if not isinstance(entry, dict):
                continue
            ref = normalize_ref(entry.get("ItemType"))
            if not ref:
                continue
            owned.add(ref)
            try:
                counts[ref] = counts.get(ref, 0) + int(entry.get("ItemCount") or 0)
            except (TypeError, ValueError):
                continue

    xp: dict[str, int] = {}
    for entry in payload.get("XPInfo") or []:
        if not isinstance(entry, dict):
            continue
        ref = normalize_ref(entry.get("ItemType"))
        if not ref:
            continue
        try:
            xp[ref] = int(entry.get("XP") or 0)
        except (TypeError, ValueError):
            continue

    return Ownership(owned=owned, xp=xp, counts=counts, synced_at=now or time.time())


def _mastery_threshold(game_ref: str) -> int:
    ref = game_ref.casefold()
    if "/lotus/powersuits/" in ref or "/lotus/types/space/" in ref:
        return _WARFRAME_XP
    return _WEAPON_XP


def mastery_state(ownership: Ownership | None, game_ref: str | None) -> str:
    """返回 ``mastered`` / ``owned`` / ``missing`` / ``unknown``。

    这是启发式判断：经验达到满级线算「已精通」，否则「已拥有」。没有账号快照
    就是 ``unknown``——不猜。
    """
    ref = normalize_ref(game_ref)
    if ownership is None or not ref:
        return "unknown"
    if ref not in ownership.owned:
        return "missing"
    if ownership.xp.get(ref, 0) >= _mastery_threshold(game_ref or ""):
        return "mastered"
    return "owned"


BADGE = {"mastered": "已精通", "owned": "已拥有", "missing": "未拥有", "unknown": ""}


def badge_text(state: str) -> str:
    return BADGE.get(state, "")


def redact(text: str) -> str:
    """把可能混进日志的票据遮掉（24 位十六进制 + 长数字串）。"""
    text = re.sub(r"\b[0-9a-fA-F]{24}\b", "***", text)
    return re.sub(r"(nonce=)[0-9]+", r"\1***", text)
