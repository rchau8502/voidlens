"""VoidLens Windows 悬浮窗：奖励界面 OCR → 中文物品 → 只读价格。

用法（Windows 10/11，游戏建议「窗口化」或「无边框全屏」）：
    VoidLensOverlay.exe            手动模式：奖励界面按 Ctrl+Alt+R
    VoidLensOverlay.exe --auto     读 EE.log，奖励选择界面出现时自动识别
    VoidLensOverlay.exe --debug    额外打印 OCR 原始行，便于排查识别问题
    VoidLensOverlay.exe --account  启动时同步账号（读游戏进程里的登录票据 → 官方快照），
                                   奖励面板会标「已精通 / 已拥有 / 未拥有」
    VoidLensOverlay.exe --account-local  零凭证模式：只解析内存里的库存 JSON，不发任何请求
    VoidLensOverlay.exe --account-probe  只诊断能不能找到票据，不请求账号端点
    VoidLensOverlay.exe --accept-risk    不开窗，直接记录「已阅读并同意风险告知」（脚本/批量部署用）
    VoidLensOverlay.exe --revoke-consent 删除本机的同意记录，账号同步立刻失效
"""

from __future__ import annotations

import argparse
import queue
import sys
import threading
import time

from . import account
from . import capture
from . import ocr as ocr_module
from .hotkey import HotkeyListener
from .index import ItemIndex
from .logwatch import LogWatcher, default_log_path
from .match import pick_rewards
from .pricing import WfmPricing
from .ui import Overlay


def enable_dpi_awareness() -> None:
    if sys.platform != "win32":
        return
    try:
        import ctypes

        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:  # noqa: BLE001 - 老系统没有 shcore
        pass


class App:
    def __init__(self, args: argparse.Namespace):
        self.args = args
        self.index = ItemIndex.load(args.items)
        self.pricing = WfmPricing()
        self.requests: "queue.Queue[str]" = queue.Queue()
        self.results: "queue.Queue[tuple]" = queue.Queue()
        self._busy = threading.Lock()
        self._closing = False

        self.ownership: account.Ownership | None = None
        self.account_error: str | None = None

        self.overlay = Overlay(
            on_refresh=self.request_capture,
            on_quit=self.shutdown,
            hotkey_label=args.hotkey.replace("+", " + ").upper(),
            debug=args.debug,
        )
        self.overlay.set_status("待命：奖励界面按 " + args.hotkey.upper())
        self._preflight_ocr()

        self.worker = threading.Thread(target=self._work_loop, name="ocr-worker", daemon=True)
        self.worker.start()

        self.hotkey: HotkeyListener | None = None
        self.hotkey_error: str | None = None
        try:
            self.hotkey = HotkeyListener(args.hotkey, self.request_capture)
            self.hotkey.start()
        except RuntimeError as exc:  # 热键被占用等
            self.hotkey_error = str(exc)

        self.account_local = bool(getattr(args, "account_local", False))
        self.account_thread: threading.Thread | None = None
        if getattr(args, "account", False) or self.account_local:
            self.account_thread = threading.Thread(target=self._account_loop, name="account-sync", daemon=True)
            self.account_thread.start()

        self.watcher: LogWatcher | None = None
        if args.auto:
            path = args.log_path or default_log_path()
            self.watcher = LogWatcher(path, on_choice=self.request_capture)
            self.watcher.start()
            self.overlay.set_status(f"自动模式：监视 {path}")

    # ---- 账号同步 -------------------------------------------------
    def _account_loop(self) -> None:
        """后台同步账号：启动一次，之后每 10 分钟刷新（游戏里换了装备不用重开）。"""
        from . import warframe_memory

        while not self._closing:
            try:
                if self.account_local:
                    ownership = warframe_memory.sync_local()
                else:
                    ownership = warframe_memory.sync()
                self.ownership = ownership
                self.account_error = None
                mastered = sum(
                    1
                    for ref in ownership.owned
                    if account.mastery_state(ownership, ref) == "mastered"
                )
                mode = "本地解析" if self.account_local else "官方快照"
                self.overlay.set_status(f"账号已就绪（{mode}）· {len(ownership)} 件 · 已精通 {mastered}", tone="ok")
                self.overlay.set_message("")
            except (account.AccountSyncError, account.AccountSyncUnavailable) as exc:
                self.account_error = str(exc)
                if not self.ownership:
                    self.overlay.set_status("账号未同步（奖励仍可识别价格）", tone="warn")
                    self.overlay.set_message(f"{exc}。详见 docs/account-sync.md。")
            except Exception as exc:  # noqa: BLE001 - 不能因为同步挂掉整个悬浮窗
                self.account_error = account.redact(str(exc))
                self.overlay.set_message(f"账号同步出错：{self.account_error}")
            for _ in range(600):
                if self._closing:
                    return
                time.sleep(1)

    # ---- 触发 -----------------------------------------------------
    def request_capture(self) -> None:
        if not self._busy.locked():
            self.requests.put_nowait("capture")

    # ---- 后台识别 -------------------------------------------------
    def _work_loop(self) -> None:
        while True:
            task = self.requests.get()
            if task is None:
                return
            with self._busy:
                try:
                    self._run_once()
                except Exception as exc:  # noqa: BLE001 - 界面要看到错误
                    self.results.put(("error", f"识别失败：{exc}"))

    def _preflight_ocr(self) -> None:
        """启动自检：没中文 OCR 引擎就直接在浮窗上说清楚，而不是等出乱码。"""
        tags = ocr_module.installed_language_tags()
        if not tags:
            self.overlay.set_status("⚠ 没找到系统 OCR 引擎，先装中文语言包", tone="warn")
            self.overlay.set_message(ocr_module.ocr_language_hint())
            return
        if not ocr_module.chinese_engine_present(tags):
            self.overlay.set_status("⚠ 缺中文 OCR 包，中文会识别成乱码", tone="warn")
            self.overlay.set_message(ocr_module.ocr_chinese_missing_hint())

    def _run_once(self) -> None:
        started = time.monotonic()
        image = capture.grab()
        band = capture.crop_reward_band(image)
        band = capture.upscale_for_ocr(band)
        try:
            ocr_result = ocr_module.recognize(band)
        except ocr_module.OcrUnavailable:
            self.results.put(("error", ocr_module.ocr_language_hint()))
            return

        lines = [line.text.strip() for line in ocr_result.lines if len(line.text.strip()) >= 2]
        if self.args.debug:
            print("[ocr] " + " | ".join(lines), flush=True)

        matches = pick_rewards(lines, self.index.items, max_rewards=4)
        if not matches:
            self.results.put(("empty", lines))
            return

        rows = []
        total = 0
        for match in matches:
            name = match.item.display
            note = ""
            price_text = "—"
            if not self.args.no_prices:
                price = self.pricing.prices(match.item.slug)
                if price.min_price is not None:
                    price_text = f"{price.min_price}p"
                    total += price.min_price
                    parts = []
                    if price.median is not None:
                        parts.append(f"中位 {price.median}p")
                    parts.append(f"在线 {price.online}")
                    note = " · ".join(parts)
                else:
                    price_text = "无在售"
            item = self.index.by_slug.get(match.item.slug)
            badge = account.badge_text(account.mastery_state(self.ownership, item.game_ref if item else None))
            if badge:
                note = (badge + " · " + note).strip(" ·")
            if match.confidence != "high":
                note = (note + " · 识别存疑").strip(" ·")
            rows.append({"name": name, "price": price_text, "note": note})

        elapsed = time.monotonic() - started
        summary = f"识别 {len(rows)} 项 · {elapsed:.1f}s"
        if total and not self.args.no_prices:
            summary += f" · 最低价合计 {total}p"
        self.results.put(("rows", rows, summary, lines))

    # ---- 主线程取结果 ---------------------------------------------
    def poll_results(self) -> None:
        try:
            while True:
                result = self.results.get_nowait()
                self._apply(result)
        except queue.Empty:
            pass
        if not self._closing:
            self.overlay.root.after(120, self.poll_results)

    def _apply(self, result: tuple) -> None:
        kind = result[0]
        if kind == "rows":
            rows, summary, lines = result[1], result[2], result[3]
            self.overlay.show()
            self.overlay.show_rows(rows)
            self.overlay.set_status(summary, "ok")
            if self.args.debug and lines:
                self.overlay.set_message(" | ".join(lines[:6]))
        elif kind == "empty":
            self.overlay.show()
            self.overlay.clear()
            self.overlay.show_lines("未识别到奖励物品。可确认：奖励界面是否已出现、是否中文客户端、游戏是否窗口化。")
            self.overlay.set_status("未匹配到物品", "warn")
            if self.args.debug:
                self.overlay.set_message(" | ".join(result[1][:8]))
        elif kind == "error":
            self.overlay.show()
            self.overlay.set_status("出错了", "warn")
            self.overlay.set_message(result[1])

    # ---- 生命周期 -------------------------------------------------
    def run(self) -> None:
        if self.hotkey_error:
            self.overlay.set_status("热键不可用", "warn")
            self.overlay.set_message(
                f"{self.hotkey_error}。可用「重新识别」按钮，或用 --hotkey ctrl+alt+t 换组合。"
            )
        self.overlay.root.after(150, self.poll_results)
        self.overlay.run()

    def shutdown(self) -> None:
        self._closing = True
        if self.hotkey:
            try:
                self.hotkey.stop()
            except Exception:  # noqa: BLE001
                pass
        if self.watcher:
            self.watcher.stop()
        self.requests.put(None)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="VoidLensOverlay", description="VoidLens Windows 奖励识别悬浮窗")
    parser.add_argument("--auto", action="store_true", help="读 EE.log，奖励界面出现时自动识别")
    parser.add_argument("--debug", action="store_true", help="打印 OCR 原始行")
    parser.add_argument("--no-prices", action="store_true", help="只识别，不请求价格")
    parser.add_argument("--hotkey", default="ctrl+alt+r", help="热键，形如 ctrl+alt+r")
    parser.add_argument("--items", default=None, help="自定义 items.json 路径")
    parser.add_argument("--log-path", default=None, help="自定义 EE.log 路径")
    parser.add_argument("--account", action="store_true", help="同步账号，给奖励标「已拥有/已精通」")
    parser.add_argument(
        "--account-local",
        action="store_true",
        help="零凭证模式：只读内存里的库存 JSON，不发任何网络请求",
    )
    parser.add_argument("--account-probe", action="store_true", help="只诊断能否找到登录票据，不请求账号端点")
    parser.add_argument("--accept-risk", action="store_true", help="记录已同意风险告知（不开窗）")
    parser.add_argument("--revoke-consent", action="store_true", help="删除本机同意记录")
    parser.add_argument("--disable-memory-read", action="store_true", help="关闸：本机彻底禁用内存读取")
    parser.add_argument("--enable-memory-read", action="store_true", help="重新允许内存读取")
    parser.add_argument("--memory-status", action="store_true", help="打印内存读取当前是否允许")
    return parser.parse_args(argv)


CONSENT_POINTS = [
    "只读屏幕、只读日志；--account 时只以 PROCESS_VM_READ 读游戏进程，找游戏自己写入的登录票据。",
    "不写内存、不注入、不加钩子、不模拟键鼠、不做宏、不挂机、不改游戏文件、不截网络包。",
    "票据不落盘、不进日志；只向 DE 官方端点要你自己的快照，不向第三方上传账号数据。",
    "DE 不为第三方工具背书，使用属灰色地带，最坏情况可能被处罚；本项目不承担封号损失。",
    "你承诺不用它做自动化/代练/工作室，出现异常立刻停用。",
]


def show_consent_dialog() -> bool:
    """开一个只读的确认窗：全文可滚动，两个按钮。返回是否同意。"""
    import tkinter as tk
    from tkinter import scrolledtext

    from . import consent

    root = tk.Tk()
    root.title("VoidLens · 使用风险告知")
    root.geometry("720x560")
    root.configure(bg="#0b0d11")
    agreed = {"value": False}

    head = tk.Label(
        root,
        text="启用「账号同步」前，请读完这段（只需一次）",
        bg="#0b0d11",
        fg="#e8edf4",
        font=("Microsoft YaHei UI", 12, "bold"),
        anchor="w",
        padx=18,
        pady=12,
    )
    head.pack(fill="x")

    body = scrolledtext.ScrolledText(
        root,
        wrap="word",
        bg="#12151c",
        fg="#c8d2df",
        insertbackground="#c8d2df",
        relief="flat",
        font=("Microsoft YaHei UI", 10),
        padx=14,
        pady=12,
    )
    body.pack(fill="both", expand=True, padx=18, pady=(0, 10))
    body.insert("1.0", consent.AGREEMENT_TEXT + "\n\n要点：\n" + "\n".join("· " + p for p in CONSENT_POINTS))
    body.configure(state="disabled")

    bar = tk.Frame(root, bg="#0b0d11")
    bar.pack(fill="x", padx=18, pady=(0, 14))

    def on_agree() -> None:
        agreed["value"] = True
        root.destroy()

    def on_quit() -> None:
        root.destroy()

    tk.Button(bar, text="退出", command=on_quit, bg="#1b2130", fg="#c8d2df", relief="flat", padx=18, pady=8).pack(side="right")
    tk.Button(bar, text="我已阅读并同意", command=on_agree, bg="#d9b45a", fg="#141310", relief="flat", padx=18, pady=8).pack(side="right", padx=10)

    root.mainloop()
    return agreed["value"]


def _ensure_consent(args: argparse.Namespace) -> bool:
    from . import consent

    try:
        record = consent.load()
    except consent.ConsentError as exc:
        print(str(exc), file=sys.stderr)
        record = None
    if consent.is_effective(record):
        return True
    if getattr(args, "accept_risk", False):
        consent.accept()
        print("已记录：你已阅读并同意风险告知（v" + consent.AGREEMENT_VERSION + "）。", flush=True)
        return True
    try:
        accepted = show_consent_dialog()
    except Exception as exc:  # noqa: BLE001 - 没图形界面时如实报错，不静默放行
        print(f"打不开确认窗（{exc}），请改用 --accept-risk 或查看 docs/risk-agreement.md", file=sys.stderr)
        return False
    if not accepted:
        print("未同意风险告知，不启用账号同步。", file=sys.stderr)
        return False
    record = consent.accept()
    print(f"已记录同意：{record.accepted_on()}（v{record.version}）", flush=True)
    return True


def main(argv: list[str] | None = None) -> int:
    enable_dpi_awareness()
    args = parse_args(argv)
    if getattr(args, "memory_status", False):
        from . import settings

        allowed = settings.memory_read_enabled()
        print(("允许" if allowed else "已禁用") + ("（" + settings.reason_disabled() + "）" if not allowed else ""), flush=True)
        return 0
    if getattr(args, "disable_memory_read", False):
        from . import settings

        settings.set_memory_read(False)
        print("已关闭内存读取：--account / --account-local / --account-probe 将拒绝运行。", flush=True)
        return 0
    if getattr(args, "enable_memory_read", False):
        from . import settings

        settings.set_memory_read(True)
        print("已重新允许内存读取（仍需同意风险告知）。", flush=True)
        return 0
    if getattr(args, "revoke_consent", False):
        from . import consent

        removed = consent.revoke()
        print("已删除本机的同意记录，账号同步失效。" if removed else "本机没有同意记录。", flush=True)
        return 0
    wants_memory = bool(
        getattr(args, "account", False)
        or getattr(args, "account_local", False)
        or getattr(args, "account_probe", False)
    )
    if wants_memory:
        from . import settings

        if not settings.memory_read_enabled():
            print(f"内存读取已关闭：{settings.reason_disabled()}。用 --enable-memory-read 重新允许。", file=sys.stderr)
            return 4
    if (getattr(args, "account", False) or getattr(args, "account_local", False)) and not _ensure_consent(args):
        return 3
    if getattr(args, "account_probe", False):
        from . import warframe_memory

        try:
            probe = warframe_memory.probe_only()
            print(probe.describe(), flush=True)
            return 0 if probe.found else 1
        except account.AccountSyncUnavailable as exc:
            print(str(exc), file=sys.stderr)
            return 2
    try:
        app = App(args)
    except ocr_module.OcrUnavailable:
        print(ocr_module.ocr_language_hint(), file=sys.stderr)
        return 2
    try:
        app.run()
    finally:
        app.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
