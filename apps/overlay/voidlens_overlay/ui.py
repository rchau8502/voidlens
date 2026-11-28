"""无边框、置顶、半透明的结果窗口。"""

from __future__ import annotations

import tkinter as tk
from tkinter import font as tkfont

BG = "#0b0b10"
PANEL = "#14141c"
INK = "#f2f0ea"
DIM = "#9a97a8"
GOLD = "#d8b25c"
PURPLE = "#9b7bff"
LINE = "#262633"
WARN = "#ffb3b3"
OK = "#8bd49c"

WIDTH = 470


class Overlay:
    def __init__(self, on_refresh=None, on_quit=None, hotkey_label: str = "Ctrl+Alt+R", debug: bool = False):
        self.on_refresh = on_refresh
        self.on_quit = on_quit
        self.debug = debug
        self._debug_lines: list[str] = []

        self.root = tk.Tk()
        self.root.title("VoidLens 奖励识别")
        self.root.overrideredirect(True)
        self.root.attributes("-topmost", True)
        try:
            self.root.attributes("-alpha", 0.95)
        except tk.TclError:
            pass

        self._font = tkfont.Font(family="Microsoft YaHei UI", size=10)
        self._title_font = tkfont.Font(family="Microsoft YaHei UI", size=11, weight="bold")
        self._small = tkfont.Font(family="Microsoft YaHei UI", size=8)

        self._build(hotkey_label)
        self.root.bind("<Escape>", lambda _event: self.hide())

    def _build(self, hotkey_label: str) -> None:
        outer = tk.Frame(self.root, bg=LINE)
        outer.pack(fill="both", expand=True)
        self.panel = tk.Frame(outer, bg=BG)
        self.panel.pack(fill="both", expand=True, padx=1, pady=1)

        header = tk.Frame(self.panel, bg=BG)
        header.pack(fill="x", padx=14, pady=(10, 4))
        self.header = header
        tk.Label(header, text="VoidLens · 奖励识别", fg=GOLD, bg=BG, font=self._title_font).pack(side="left")
        close = tk.Label(header, text="✕", fg=DIM, bg=BG, font=self._font, cursor="hand2")
        close.pack(side="right")
        close.bind("<Button-1>", lambda _event: self._quit())

        self.subtitle = tk.Label(
            self.panel,
            text=f"奖励界面按 {hotkey_label} 识别 · Esc 隐藏 · 拖动标题移动",
            fg=DIM,
            bg=BG,
            font=self._small,
            anchor="w",
        )
        self.subtitle.pack(fill="x", padx=14)

        self.status = tk.Label(self.panel, text="待命", fg=DIM, bg=BG, font=self._small, anchor="w")
        self.status.pack(fill="x", padx=14, pady=(4, 6))

        self.rows_frame = tk.Frame(self.panel, bg=BG)
        self.rows_frame.pack(fill="x", padx=10)

        self.message = tk.Label(self.panel, text="", fg=WARN, bg=BG, font=self._small, anchor="w", justify="left", wraplength=430)
        self.message.pack(fill="x", padx=14)

        footer = tk.Frame(self.panel, bg=BG)
        footer.pack(fill="x", padx=14, pady=(6, 10))
        self.refresh_button = tk.Label(
            footer, text="重新识别", fg=BG, bg=GOLD, font=self._small, padx=10, pady=3, cursor="hand2"
        )
        self.refresh_button.pack(side="left")
        self.refresh_button.bind("<Button-1>", lambda _event: self._refresh())
        tk.Label(footer, text="只读屏幕 · 不注入游戏", fg=DIM, bg=BG, font=self._small).pack(side="right")

        self.header.bind("<Button-1>", self._start_drag)
        self.header.bind("<B1-Motion>", self._drag)
        self.subtitle.bind("<Button-1>", self._start_drag)
        self.subtitle.bind("<B1-Motion>", self._drag)

        self._resize(3)
        self._place()

    # ---- 窗口行为 -------------------------------------------------
    def _start_drag(self, event) -> None:
        self._drag_offset = (event.x_root - self.root.winfo_x(), event.y_root - self.root.winfo_y())

    def _drag(self, event) -> None:
        dx, dy = self._drag_offset
        self.root.geometry(f"+{event.x_root - dx}+{event.y_root - dy}")

    def _place(self) -> None:
        screen_w = self.root.winfo_screenwidth()
        screen_h = self.root.winfo_screenheight()
        self.root.update_idletasks()
        height = self.root.winfo_height() or 220
        self.root.geometry(f"+{screen_w - WIDTH - 32}+{screen_h - height - 96}")

    def _resize(self, row_count: int) -> None:
        height = 118 + row_count * 52 + (46 if self.debug else 0)
        self.root.geometry(f"{WIDTH}x{max(180, height)}")

    def _refresh(self) -> None:
        if self.on_refresh:
            self.on_refresh()

    def _quit(self) -> None:
        if self.on_quit:
            self.on_quit()
        self.root.destroy()

    # ---- 内容 -----------------------------------------------------
    def set_status(self, text: str, tone: str = "dim") -> None:
        color = {"ok": OK, "warn": WARN, "dim": DIM}.get(tone, DIM)
        self.status.configure(text=text, fg=color)

    def set_message(self, text: str) -> None:
        self.message.configure(text=text)

    def clear(self) -> None:
        for child in self.rows_frame.winfo_children():
            child.destroy()
        self.set_message("")

    def show_rows(self, rows: list[dict]) -> None:
        self.clear()
        for row in rows:
            card = tk.Frame(self.rows_frame, bg=PANEL)
            card.pack(fill="x", pady=2)
            name = row.get("name", "")
            tk.Label(card, text=name, fg=INK, bg=PANEL, font=self._font, anchor="w", justify="left", wraplength=300).pack(
                side="left", padx=10, pady=6
            )
            price_text = row.get("price", "")
            price_label = tk.Label(card, text=price_text, fg=GOLD, bg=PANEL, font=self._font, anchor="e")
            price_label.pack(side="right", padx=10)
            if row.get("note"):
                tk.Label(card, text=row["note"], fg=DIM, bg=PANEL, font=self._small).pack(side="right")
        self._resize(max(1, len(rows)))

    def show_lines(self, text: str) -> None:
        self._debug_lines = text.splitlines()
        self.clear()
        for line in self._debug_lines[:8]:
            tk.Label(self.rows_frame, text=line, fg=DIM, bg=BG, font=self._small, anchor="w").pack(fill="x", padx=8)
        self._resize(max(1, len(self._debug_lines[:8])))
        self._place()

    def show(self) -> None:
        self.root.deiconify()
        self.root.attributes("-topmost", True)

    def hide(self) -> None:
        self.root.withdraw()

    def run(self) -> None:
        self.root.mainloop()
