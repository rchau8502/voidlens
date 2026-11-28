"""EE.log 监视：奖励界面出现时自动触发识别（可选）。"""

from __future__ import annotations

import os
import re
import threading
import time
from pathlib import Path

CHOICE_PATTERN = re.compile(r"ProjectionRewardChoice", re.IGNORECASE)
DONE_PATTERN = re.compile(r"Got rewards", re.IGNORECASE)


def default_log_path() -> Path:
    local = os.environ.get("LOCALAPPDATA", "")
    return Path(local) / "Warframe" / "EE.log"


class LogWatcher(threading.Thread):
    """从文件末尾 tail，只关心「奖励选择界面出现」与「奖励拿完」两个事件。"""

    def __init__(self, path: Path, on_choice, on_done=None, poll: float = 0.4):
        super().__init__(name="log-watch", daemon=True)
        self.path = Path(path)
        self.on_choice = on_choice
        self.on_done = on_done
        self.poll = poll
        self._stop = threading.Event()
        self._in_choice = False

    def stop(self) -> None:
        self._stop.set()

    def run(self) -> None:
        while not self._stop.is_set():
            if not self.path.exists():
                time.sleep(1.5)
                continue
            try:
                with self.path.open("r", encoding="utf-8", errors="ignore") as handle:
                    handle.seek(0, os.SEEK_END)
                    while not self._stop.is_set():
                        line = handle.readline()
                        if not line:
                            time.sleep(self.poll)
                            continue
                        if CHOICE_PATTERN.search(line) and not self._in_choice:
                            self._in_choice = True
                            self._safe(self.on_choice)
                        elif DONE_PATTERN.search(line) and self._in_choice:
                            self._in_choice = False
                            self._safe(self.on_done)
            except OSError:
                time.sleep(1.5)

    @staticmethod
    def _safe(callback) -> None:
        if callback is None:
            return
        try:
            callback()
        except Exception:  # noqa: BLE001
            pass
