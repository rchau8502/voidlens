"""使用风险告知与同意记录。

这不是法律意义上的合同，而是一份把话说清楚的确认单：
- 我们在技术上到底做了什么、没做什么（白名单写死在代码里，见 tests/test_safety_guards.py）
- DE 对第三方工具的口径，以及为什么风险不为零
- 用户点了「同意」之后，我们把版本号、时间和文本指纹记在本地；撤回就删掉

纯逻辑：不依赖 Windows，也不在 import 时弹窗。
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path

AGREEMENT_VERSION = "1.2"

AGREEMENT_TEXT = """\
VoidLens 使用风险告知（v1.2）

一、这个工具做什么
1. 只读屏幕：识别开核桃界面的四个奖励，匹配中文名与价格。
2. 只读日志：可选跟随 EE.log 自动触发识别。
3. 只读内存：仅在你主动加 --account 时，以 PROCESS_VM_READ 权限扫描游戏进程；
   找游戏自己写进内存的登录票据（accountId + nonce），再请求 DE 官方 Companion
   账号端点获取你自己的库存快照。
4. 零凭证模式（--account-local）：同样只读内存，但直接解析内存里已有的库存 JSON，
   不读登录票据、不发任何网络请求。

二、这个工具绝不做什么
1. 不写游戏内存、不分配远程内存、不注入 DLL、不建立远程线程、不加系统钩子。
2. 不模拟键鼠、不自动点击、不做宏、不自动执行游戏内动作、不挂机。
3. 不修改游戏文件、不拦截或篡改游戏网络流量、不绕过任何反作弊或校验。
4. 不把登录票据写入磁盘或日志；不向 DE 以外的服务器上传任何账号数据。
5. 不读出你的密码、邮箱或支付信息；零凭证模式不向 DE 发送任何请求。

三、风险，如实说
1. DE 不禁止「只读的第三方辅助」，但也不为任何第三方工具背书；
   使用第三方工具本身属于灰色地带，最坏情况下账号可能被处罚。
2. 账号端点没有公开文档，DE 可以随时变更或封禁这类请求。
3. 我们做了能做的隔离（只读、默认关闭、票据不落盘、限速、异常脱敏），
   但无法承诺「零风险」，也无法对封号造成的损失负责。

四、你需要承诺
1. 不修改本工具去实现自动化、宏、挂机或任何代替你操作游戏的行为。
2. 不把本工具用于账号共享、代练、脚本工作室等场景。
3. 出现异常（崩溃、封禁提示、可疑网络请求）立刻停用并向项目反馈。
4. 你已年满 13 岁，或已获得监护人同意。

五、同意与撤回
任何时候都可以用 --disable-memory-read 彻底关掉内存读取（或设环境变量
VOIDLENS_NO_MEMORY=1），关掉后相关参数直接拒绝运行，不是仅作提示。

点「同意」即表示你读过以上内容并自行承担使用风险；
记录只存在本机（版本号、时间、文本指纹）。随时可用 --revoke-consent 删除，
删除后账号同步立即失效。不加 --account 时，本工具只读屏幕，不碰游戏进程。
"""


class ConsentError(RuntimeError):
    """同意记录损坏或不可写。"""


def agreement_digest(text: str | None = None) -> str:
    body = (text if text is not None else AGREEMENT_TEXT).strip()
    return hashlib.sha256(body.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class ConsentRecord:
    version: str
    accepted_at: float
    text_sha256: str
    platform: str = ""

    def accepted_on(self) -> str:
        return time.strftime("%Y-%m-%d %H:%M", time.localtime(self.accepted_at))


def consent_path() -> Path:
    """本机同意记录的位置（不放游戏目录，也不放仓库里）。"""
    if sys.platform == "win32":
        base = os.environ.get("APPDATA") or str(Path.home() / "AppData" / "Roaming")
        return Path(base) / "VoidLens" / "consent.json"
    base = os.environ.get("XDG_CONFIG_HOME") or str(Path.home() / ".config")
    return Path(base) / "voidlens" / "consent.json"


def load(path: Path | None = None) -> ConsentRecord | None:
    target = Path(path) if path else consent_path()
    try:
        raw = json.loads(target.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, ValueError) as exc:
        raise ConsentError(f"同意记录读不出来：{exc}") from exc
    if not isinstance(raw, dict):
        raise ConsentError("同意记录格式不对")
    try:
        return ConsentRecord(
            version=str(raw["version"]),
            accepted_at=float(raw["accepted_at"]),
            text_sha256=str(raw["text_sha256"]),
            platform=str(raw.get("platform", "")),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise ConsentError("同意记录缺字段") from exc


def save(record: ConsentRecord, path: Path | None = None) -> Path:
    target = Path(path) if path else consent_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": record.version,
        "accepted_at": record.accepted_at,
        "text_sha256": record.text_sha256,
        "platform": record.platform or sys.platform,
    }
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    tmp.replace(target)
    return target


def revoke(path: Path | None = None) -> bool:
    target = Path(path) if path else consent_path()
    try:
        target.unlink()
        return True
    except FileNotFoundError:
        return False
    except OSError as exc:
        raise ConsentError(f"删不掉同意记录：{exc}") from exc


def is_effective(
    record: ConsentRecord | None,
    expected_version: str = AGREEMENT_VERSION,
    expected_digest: str | None = None,
) -> bool:
    """记录存在、版本一致、且对应的正是当前这份文本。"""
    if record is None:
        return False
    if record.version != expected_version:
        return False
    digest = expected_digest if expected_digest is not None else agreement_digest()
    return record.text_sha256 == digest


def accept(path: Path | None = None, now: float | None = None) -> ConsentRecord:
    record = ConsentRecord(
        version=AGREEMENT_VERSION,
        accepted_at=float(now if now is not None else time.time()),
        text_sha256=agreement_digest(),
        platform=sys.platform,
    )
    save(record, path)
    return record
