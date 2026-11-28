# v2 中文 OCR 开核桃悬浮窗：技术方案

> 来源：David 的调研（WFInfo / wfinfo-ng / Cephalon Cuda / AlecaFrame 文档 / DE 政策），2026-11-27。本文只保留结论与落地顺序。

## 结论先说

- EE.log 只能告诉我们**什么时候截**，四个奖励本身不在日志里（官方论坛确认：自己的奖励有日志，队友的四个选项没有）。
- 中文识别本身不是壁垒：Tesseract 5 已带 `chi_sim`，WFInfo 就在用。
- 真正的难点是 **OCR 文本 → 中文物品名 → 价格** 的消歧。这一层平台无关，已在 `packages/core/src/ocr/match.ts` 实现（归一化 + 编辑距离 + bigram + 包含兜底 + 置信度分档）。

## 一、触发与截屏

- 读 `%LOCALAPPDATA%\Warframe\EE.log`（每次启动重写）。优先 DBWIN 共享内存抓 OutputDebugString（WFInfo 做法，绕开文件缓冲延迟），tail 文件兜底。
- 事件串：`ProjectionsCountdown.swf` → `ProjectionRewardChoice.swf` → `Relic rewards initialized` / `Pause countdown done` → 截一帧；`Got rewards` 停。
- Windows Graphics Capture / DXGI Desktop Duplication，只截游戏窗口一帧；全屏 / 无边框 / 窗口都覆盖。
- HDR 下颜色阈值会失效，先转 SDR 或改用亮度阈值。

## 二、奖励卡切分（不写死坐标）

- 照 WFInfo `ExtractPartBoxAutomatically`：屏幕中心取横向带 → 按 UI 主题色阈值统计每行像素密度 → 在 50%–100% UI 缩放里拟合参考模板（`pixleRewardWidth=968`@100%）→ 得分最低即当前缩放 → 按列密度谷值切 1–4 张卡（卡数 = 队伍人数）。
- 兜底：卡片边框轮廓检测 + 四边对齐校验；再不行给一次拖框校准（AF 也让用户填 scaling）。
- 每卡取底部名称区，3× 放大、灰度、局部自适应二值化；中文细笔画不能用全局阈值。

## 三、中文识别

- v1：Tesseract 5 + `chi_sim`，4 个 engine 实例并行跑 4 张卡；白名单 CJK+拉丁（Prime/数字/·）；保留 WFInfo 的 CJK 参数（`textord_noise_normratio=2.0`、`chop_enable=0`、`user_defined_dpi=300`、`segment_nonalphabetic_script=1`）。
- v2：换 PP-OCRv5（ONNX），接口抽象，同一批截图 A/B 比准确率。
- 不做全文识别，只做候选集打分：候选 = dict.zh + 蓝图拼接 + WM zh-hans + 用户别名。

## 四、误识别兜底

- 匹配阶梯：归一化精确 → 编辑距离 ≤ max(1,len/4) → 字符 bigram 相似度 → 拼音首字母 → 图标 pHash 弱校验（很多 Prime 部件共用蓝图图标，只作 tie-break）。
- 三档置信度：高直接显示；中带「?」；低弹 2–3 个候选让用户点，点选写回别名表（按用户学习）。
- 宁可显示「未识别」也不猜价格；卡数异常或框不齐自动换阈值重试 3 次，仍失败给 F9 手动重试。
- 评测：录 100 张真实奖励屏（本地存），卡级 top1 ≥99%、需人工纠正 ≤2%、单屏 ≤500ms，不达标不发布。

## 五、EE.log 还能复用

时机（上面）、任务/节点/人数/队友名、自己的奖励路径 `VoidProjections: X gets reward /Lotus/StoreItems/...`（选完校验 OCR、写历史）、`MatchingService::EndSession` 收尾。

## 六、合规

只读日志 + 截屏 + 置顶点击穿透 overlay；不读内存、不注入、不模拟点击，奖励仍由玩家点。DE 立场：第三方软件自担风险，禁作弊/挂机/宏。

## 七、落地顺序与选型

1. 触发 + 截屏 + 画框（无 OCR 调试模式）
2. OCR + 候选匹配 + 置信度（core 匹配层已先行）
3. 价格 overlay + 纠正 UI + 别名学习
4. 评测达标再发 v2

选型：Tauri 2（Rust：windows-rs 做 DXGI/DBWIN，tesseract binding），复用现有 React UI；POC 阶段可对照 WFInfo（Apache-2.0，保留 NOTICE）验证切分准确率再迁。

## 参考

- WFInfo 源码（Ocr.cs 切分、TesseractService zh-hans、DBWIN）：https://github.com/WFCD/WFinfo
- EE.log 事件串与「自己的有、队友没有」：https://forums.warframe.com/topic/1475535-logging-relic-reward-options-from-fissures-to-eelog/
- wfinfo-ng（EE.log 触发 + 截图 OCR、缓冲坑）：https://github.com/knoellle/wfinfo-ng
- AlecaFrame 语言表 / FAQ：https://docs.alecaframe.com/language-compatibility · https://docs.alecaframe.com/faq
- Cephalon Cuda（同类 EE.log+DXGI+OCR）：https://www.nexusmods.com/warframe/mods/12
- Tesseract chi_sim：https://github.com/tesseract-ocr/tessdata · PaddleOCR：https://github.com/PaddlePaddle/PaddleOCR
- DE 第三方软件政策：https://support.warframe.com/hc/en-us/articles/360030014351-Third-Party-Software-and-You
