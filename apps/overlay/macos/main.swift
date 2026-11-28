// VoidLens macOS 悬浮窗（当前环境可运行版）
// 用法：
//   VoidLensOverlay.app            手动模式：奖励界面按 Ctrl+Alt+R
//   VoidLensOverlay --image a.png --json   无窗口：对图片做 OCR + 匹配 + 价格，输出 JSON

import AppKit
import Carbon
import CoreGraphics
import ScreenCaptureKit
import Vision

// MARK: - 模型

struct Item {
    let slug: String
    let zh: String
    let en: String
    var display: String { zh.isEmpty ? (en.isEmpty ? slug : en) : zh }
}

struct Match {
    let item: Item
    let score: Double
    let confidence: String
    let truncated: Bool
}

struct Price {
    let minPrice: Int?
    let p25: Int?
    let median: Int?
    let count: Int
    let online: Int
}

struct OCRLine {
    let text: String
    let box: CGRect
}

enum AnalyzeError: Error, LocalizedError {
    case screenPermission
    case noImage
    case ocr(String)
    case items(String)
    case image(String)

    var errorDescription: String? {
        switch self {
        case .screenPermission:
            return "需要屏幕录制权限：系统设置 → 隐私与安全性 → 屏幕与系统音频录制 → 勾选 VoidLensOverlay（或启动它的终端）。授权后请退出并重新打开本程序再试。"
        case .noImage:
            return "抓屏失败：请确认游戏使用窗口化或无边框全屏。"
        case .ocr(let message):
            return "OCR 失败：\(message)"
        case .items(let message):
            return "物品索引加载失败：\(message)"
        case .image(let message):
            return message
        }
    }
}

// MARK: - 名称规范化与匹配（与 packages/core/src/ocr/match.ts 同口径）

func normalizeName(_ raw: String) -> String {
    let folded = raw.precomposedStringWithCompatibilityMapping.lowercased()
    var out = String.UnicodeScalarView()
    for scalar in folded.unicodeScalars {
        if CharacterSet.whitespacesAndNewlines.contains(scalar) { continue }
        if CharacterSet.punctuationCharacters.contains(scalar) { continue }
        if CharacterSet.symbols.contains(scalar) { continue }
        out.append(scalar)
    }
    return String(out)
}

func normalizeOCRText(_ raw: String) -> String {
    let folded = raw.precomposedStringWithCompatibilityMapping.lowercased()
    var out = String.UnicodeScalarView()
    for scalar in folded.unicodeScalars {
        if CharacterSet.alphanumerics.contains(scalar) || (scalar.value >= 0x4E00 && scalar.value <= 0x9FFF) {
            out.append(scalar)
        }
    }
    return String(out)
}

func levenshtein(_ a: String, _ b: String) -> Int {
    if a == b { return 0 }
    let left = Array(a)
    let right = Array(b)
    if left.isEmpty { return right.count }
    if right.isEmpty { return left.count }
    var previous = Array(0...right.count)
    var current = [Int](repeating: 0, count: right.count + 1)
    for i in 1...left.count {
        current[0] = i
        for j in 1...right.count {
            let cost = left[i - 1] == right[j - 1] ? 0 : 1
            current[j] = min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost)
        }
        previous = current
    }
    return previous[right.count]
}

func bigrams(_ text: String) -> Set<String> {
    let chars = Array(text)
    if chars.count < 2 { return chars.isEmpty ? [] : [text] }
    var set = Set<String>()
    for index in 0..<(chars.count - 1) {
        set.insert(String(chars[index...index + 1]))
    }
    return set
}

func diceCoefficient(_ a: String, _ b: String) -> Double {
    if a.isEmpty || b.isEmpty { return 0 }
    if a == b { return 1 }
    let left = bigrams(a)
    let right = bigrams(b)
    if left.isEmpty || right.isEmpty { return 0 }
    let overlap = left.intersection(right).count
    return 2.0 * Double(overlap) / Double(left.count + right.count)
}

func similarity(_ a: String, _ b: String) -> Double {
    if a.isEmpty || b.isEmpty { return 0 }
    if a == b { return 1 }
    let distance = Double(levenshtein(a, b))
    let edit = 1 - distance / Double(max(a.count, b.count))
    let dice = diceCoefficient(a, b)
    var score = 0.65 * edit + 0.35 * dice
    let shorter = a.count <= b.count ? a : b
    let longer = a.count <= b.count ? b : a
    if shorter.count >= 3 && longer.contains(shorter) {
        score = max(score, 0.85)
    }
    return score
}

func confidenceOf(_ score: Double) -> String {
    if score >= 0.88 { return "high" }
    if score >= 0.70 { return "medium" }
    return "low"
}

func matchOCR(_ raw: String, items: [Item], limit: Int = 3) -> [Match] {
    let query = normalizeOCRText(raw)
    if query.count < 2 { return [] }

    var best: [String: Match] = [:]
    for item in items {
        var bestScore = 0.0
        var truncated = false
        for name in [item.zh, item.en, item.slug] {
            let normalized = normalizeName(name)
            if normalized.count < 2 { continue }
            let score = similarity(query, normalized)
            if score > bestScore {
                bestScore = score
                truncated = query.count >= 3 && query.count < normalized.count && normalized.hasPrefix(query)
            }
        }
        if bestScore >= 0.5 {
            var level = confidenceOf(bestScore)
            if truncated && level == "high" { level = "medium" }
            best[item.slug] = Match(item: item, score: bestScore, confidence: level, truncated: truncated)
        }
    }

    return best.values
        .sorted { lhs, rhs in
            if lhs.score != rhs.score { return lhs.score > rhs.score }
            if lhs.item.display.count != rhs.item.display.count {
                return lhs.item.display.count < rhs.item.display.count
            }
            return lhs.item.display < rhs.item.display
        }
        .prefix(limit)
        .map { $0 }
}

func pickRewards(lines: [String], items: [Item], maxRewards: Int = 4) -> [Match] {
    var seen: [String: Match] = [:]
    for line in lines {
        let candidates = matchOCR(line, items: items, limit: 2).filter { $0.confidence != "low" }
        guard let best = candidates.first else { continue }
        for match in candidates {
            // 同一行只额外接受与最佳候选接近的第二个结果，避免相邻遗物被误当奖励。
            if match.item.slug != best.item.slug && match.score < best.score - 0.03 { continue }
            if let current = seen[match.item.slug] {
                if match.score > current.score { seen[match.item.slug] = match }
            } else {
                seen[match.item.slug] = match
            }
        }
    }
    return seen.values
        .sorted { lhs, rhs in
            if lhs.score != rhs.score { return lhs.score > rhs.score }
            if lhs.item.display.count != rhs.item.display.count {
                return lhs.item.display.count < rhs.item.display.count
            }
            return lhs.item.display < rhs.item.display
        }
        .prefix(maxRewards)
        .map { $0 }
}

// MARK: - 物品索引

final class ItemIndex {
    let items: [Item]
    let bySlug: [String: Item]

    init(items: [Item]) {
        self.items = items
        var map: [String: Item] = [:]
        for item in items { map[item.slug] = item }
        self.bySlug = map
    }

    static func load(path: String) throws -> ItemIndex {
        guard let data = FileManager.default.contents(atPath: path) else {
            throw AnalyzeError.items("读不到文件 \(path)")
        }
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let entries = root["items"] as? [[String: Any]] else {
            throw AnalyzeError.items("格式不对（需要 build-overlay-index.mjs 的输出）")
        }
        let items = entries.compactMap { entry -> Item? in
            guard let slug = entry["s"] as? String else { return nil }
            return Item(slug: slug, zh: entry["z"] as? String ?? "", en: entry["e"] as? String ?? "")
        }
        if items.isEmpty { throw AnalyzeError.items("索引为空") }
        return ItemIndex(items: items)
    }
}

// MARK: - OCR（Vision，本机自带中文识别）

func ocrLines(from image: CGImage) throws -> [OCRLine] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.recognitionLanguages = ["zh-Hans", "en-US"]

    let handler = VNImageRequestHandler(cgImage: image, options: [:])
    do {
        try handler.perform([request])
    } catch {
        throw AnalyzeError.ocr(error.localizedDescription)
    }

    let observations = request.results ?? []
    return observations.compactMap { observation -> OCRLine? in
        guard let candidate = observation.topCandidates(1).first else { return nil }
        let text = candidate.string.trimmingCharacters(in: .whitespacesAndNewlines)
        if text.count < 2 { return nil }
        return OCRLine(text: text, box: observation.boundingBox)
    }
}

// MARK: - 抓屏

func mouseLocationCG() -> CGPoint {
    if let event = CGEvent(source: nil) {
        return event.location
    }
    return .zero
}

func displayUnderMouse() -> CGDirectDisplayID {
    let point = mouseLocationCG()
    var count: UInt32 = 0
    guard CGGetActiveDisplayList(0, nil, &count) == .success, count > 0 else { return CGMainDisplayID() }
    var displays = [CGDirectDisplayID](repeating: 0, count: Int(count))
    if CGGetActiveDisplayList(count, &displays, &count) == .success {
        for index in 0..<Int(count) {
            let bounds = CGDisplayBounds(displays[index])
            if bounds.contains(point) { return displays[index] }
        }
    }
    return CGMainDisplayID()
}

/// 悬浮窗自身窗口号：抓屏时排除，避免把面板上的文字 OCR 进去。
var ownWindowNumber: CGWindowID = 0

func captureScreen() throws -> CGImage {
    if !CGPreflightScreenCaptureAccess() {
        _ = CGRequestScreenCaptureAccess()
        throw AnalyzeError.screenPermission
    }
    guard #available(macOS 14.0, *) else {
        throw AnalyzeError.noImage
    }
    let point = mouseLocationCG()
    let semaphore = DispatchSemaphore(value: 0)
    var captured: CGImage?
    var failure: Error?
    Task {
        do {
            let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
            guard let display = content.displays.first(where: { $0.frame.contains(point) }) ?? content.displays.first else {
                throw AnalyzeError.noImage
            }
            let ownWindows = content.windows.filter { $0.windowID == ownWindowNumber }
            let filter = SCContentFilter(display: display, excludingWindows: ownWindows)
            let config = SCStreamConfiguration()
            config.width = display.width
            config.height = display.height
            config.showsCursor = false
            captured = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
        } catch {
            failure = error
        }
        semaphore.signal()
    }
    _ = semaphore.wait(timeout: .now() + 10)
    if let failure { throw failure }
    guard let captured else { throw AnalyzeError.noImage }
    return captured
}

func cropRewardBand(_ image: CGImage, fractions: (Double, Double, Double, Double) = (0.10, 0.25, 0.90, 0.80)) -> CGImage {
    let width = Double(image.width)
    let height = Double(image.height)
    let rect = CGRect(
        x: width * fractions.0,
        y: height * fractions.1,
        width: width * (fractions.2 - fractions.0),
        height: height * (fractions.3 - fractions.1)
    ).integral
    return image.cropping(to: rect) ?? image
}

// MARK: - 价格（warframe.market v2，只读，2 req/s）

final class Pricing {
    static let shared = Pricing()

    private var cache: [String: (Date, Price)] = [:]
    private let userAgent = "voidlens-overlay/0.1 (+https://github.com/rchau8502/voidlens)"
    private var lastRequest = Date.distantPast

    func price(for slug: String, useCache: Bool = true) -> Price? {
        if useCache, let cached = cache[slug], Date().timeIntervalSince(cached.0) < 60 {
            return cached.1
        }
        let wait = 0.5 - Date().timeIntervalSince(lastRequest)
        if wait > 0 { Thread.sleep(forTimeInterval: wait) }
        lastRequest = Date()

        guard let url = URL(string: "https://api.warframe.market/v2/orders/item/\(slug)") else { return nil }
        var request = URLRequest(url: url)
        request.timeoutInterval = 15
        request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("zh-hans", forHTTPHeaderField: "Language")
        request.setValue("pc", forHTTPHeaderField: "Platform")

        let semaphore = DispatchSemaphore(value: 0)
        var payload: [String: Any]?
        URLSession.shared.dataTask(with: request) { data, _, _ in
            if let data = data {
                payload = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            }
            semaphore.signal()
        }.resume()
        _ = semaphore.wait(timeout: .now() + 20)

        guard let orders = payload?["data"] as? [[String: Any]] else { return nil }
        let price = summarize(orders: orders)
        cache[slug] = (Date(), price)
        return price
    }

    private func summarize(orders: [[String: Any]]) -> Price {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let now = Date()
        var prices: [Int] = []
        var online = 0
        for order in orders {
            guard (order["type"] as? String) == "sell" else { continue }
            if let visible = order["visible"] as? Bool, visible == false { continue }
            let user = order["user"] as? [String: Any] ?? [:]
            if let stamp = user["lastSeen"] as? String, let seen = formatter.date(from: stamp) {
                if now.timeIntervalSince(seen) > 48 * 3600 { continue }
            }
            let platinum: Int
            if let value = order["platinum"] as? Int {
                platinum = value
            } else if let value = order["platinum"] as? Double {
                platinum = Int(value)
            } else {
                continue
            }
            if platinum <= 0 { continue }
            prices.append(platinum)
            let status = (user["status"] as? String ?? "").lowercased()
            if status == "ingame" || status == "online" { online += 1 }
        }
        prices.sort()
        guard !prices.isEmpty else { return Price(minPrice: nil, p25: nil, median: nil, count: 0, online: 0) }
        return Price(
            minPrice: prices.first,
            p25: percentile(prices, 0.25),
            median: percentile(prices, 0.5),
            count: prices.count,
            online: online
        )
    }

    private func percentile(_ sorted: [Int], _ ratio: Double) -> Int {
        if sorted.count == 1 { return sorted[0] }
        let position = Double(sorted.count - 1) * ratio
        let lower = Int(floor(position))
        let upper = Int(ceil(position))
        if lower == upper { return sorted[lower] }
        let weight = position - Double(lower)
        return Int((Double(sorted[lower]) * (1 - weight) + Double(sorted[upper]) * weight).rounded())
    }
}

// MARK: - 分析管线

struct Analysis {
    let lines: [String]
    let matches: [Match]
    let prices: [String: Price]
    let seconds: Double
}

func analyze(image: CGImage, index: ItemIndex, withPrices: Bool) throws -> Analysis {
    let started = Date()
    let band = cropRewardBand(image)
    let lines = try ocrLines(from: band).map { $0.text }
    let matches = pickRewards(lines: lines, items: index.items)
    var prices: [String: Price] = [:]
    if withPrices {
        let pricing = Pricing.shared
        for match in matches {
            if let price = pricing.price(for: match.item.slug) {
                prices[match.item.slug] = price
            }
        }
    }
    return Analysis(lines: lines, matches: matches, prices: prices, seconds: Date().timeIntervalSince(started))
}

// MARK: - 无窗口模式（便于在本机验证）

func loadCGImage(path: String) -> CGImage? {
    guard let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil) else { return nil }
    return CGImageSourceCreateImageAtIndex(source, 0, nil)
}

func runHeadless(imagePath: String, itemsPath: String, withPrices: Bool, json: Bool) -> Int32 {
    do {
        let index = try ItemIndex.load(path: itemsPath)
        guard let image = loadCGImage(path: imagePath) else {
            throw AnalyzeError.image("读不到图片 \(imagePath)")
        }
        let result = try analyze(image: image, index: index, withPrices: withPrices)
        if json {
            var payload: [String: Any] = [
                "lines": result.lines,
                "seconds": (result.seconds * 100).rounded() / 100,
                "matches": result.matches.map { match -> [String: Any] in
                    [
                        "slug": match.item.slug,
                        "name": match.item.display,
                        "score": (match.score * 1000).rounded() / 1000,
                        "confidence": match.confidence,
                    ]
                },
            ]
            if withPrices {
                payload["prices"] = result.prices.mapValues { price -> [String: Any] in
                    [
                        "min": price.minPrice as Any,
                        "p25": price.p25 as Any,
                        "median": price.median as Any,
                        "count": price.count,
                        "online": price.online,
                    ]
                }
            }
            let data = try JSONSerialization.data(withJSONObject: payload, options: [.prettyPrinted, .sortedKeys])
            print(String(data: data, encoding: .utf8) ?? "{}")
        } else {
            for match in result.matches {
                let price = result.prices[match.item.slug]
                let priceText = price?.minPrice.map { "\($0)p" } ?? "—"
                print("\(priceText)\t\(match.item.display)\t\(match.confidence)")
            }
        }
        return 0
    } catch {
        FileHandle.standardError.write((error.localizedDescription + "\n").data(using: .utf8)!)
        return 1
    }
}

// MARK: - 悬浮窗

final class OverlayPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }

    override func cancelOperation(_ sender: Any?) {
        orderOut(nil)
    }

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 53 { // Esc
            orderOut(nil)
            return
        }
        super.keyDown(with: event)
    }
}

final class OverlayController {
    let panel: OverlayPanel
    private let statusLabel = NSTextField(labelWithString: "待命")
    private let rowsStack = NSStackView()
    private let titleLabel = NSTextField(labelWithString: "VoidLens · 奖励识别")
    private let subtitleLabel = NSTextField(labelWithString: "奖励界面按 Ctrl+Alt+R 识别 · 拖动标题移动")
    private let refreshButton = NSButton(title: "重新识别", target: nil, action: nil)
    private let hideButton = NSButton(title: "隐藏", target: nil, action: nil)
    private let onRefresh: () -> Void

    init(onRefresh: @escaping () -> Void) {
        self.onRefresh = onRefresh
        panel = OverlayPanel(
            contentRect: NSRect(x: 0, y: 0, width: 470, height: 260),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        panel.level = .floating
        panel.isOpaque = false
        panel.backgroundColor = NSColor(calibratedRed: 0.05, green: 0.05, blue: 0.08, alpha: 0.94)
        panel.hasShadow = true
        panel.isMovableByWindowBackground = true
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        buildUI()
    }

    private func buildUI() {
        let effect = NSVisualEffectView()
        effect.material = .hudWindow
        effect.blendingMode = .withinWindow
        effect.state = .active
        effect.wantsLayer = true
        effect.layer?.cornerRadius = 14
        effect.layer?.masksToBounds = true
        panel.contentView = effect

        titleLabel.font = NSFont.systemFont(ofSize: 14, weight: .semibold)
        titleLabel.textColor = NSColor(calibratedRed: 0.85, green: 0.70, blue: 0.36, alpha: 1)
        subtitleLabel.font = NSFont.systemFont(ofSize: 10)
        subtitleLabel.textColor = .secondaryLabelColor
        statusLabel.font = NSFont.systemFont(ofSize: 10)
        statusLabel.textColor = .secondaryLabelColor

        rowsStack.orientation = .vertical
        rowsStack.spacing = 4
        rowsStack.alignment = .leading

        refreshButton.target = self
        refreshButton.action = #selector(handleRefresh)
        refreshButton.bezelStyle = .rounded
        refreshButton.controlSize = .small
        hideButton.target = self
        hideButton.action = #selector(handleHide)
        hideButton.bezelStyle = .rounded
        hideButton.controlSize = .small

        let footer = NSStackView(views: [refreshButton, NSView(), hideButton])
        footer.orientation = .horizontal
        footer.spacing = 8

        let stack = NSStackView(views: [titleLabel, subtitleLabel, statusLabel, rowsStack, footer])
        stack.orientation = .vertical
        stack.spacing = 6
        stack.alignment = .leading
        stack.translatesAutoresizingMaskIntoConstraints = false
        stack.edgeInsets = NSEdgeInsets(top: 12, left: 14, bottom: 12, right: 14)
        effect.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: effect.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: effect.trailingAnchor),
            stack.topAnchor.constraint(equalTo: effect.topAnchor),
            stack.bottomAnchor.constraint(equalTo: effect.bottomAnchor),
        ])

        placeBottomRight()
        panel.orderFrontRegardless()
    }

    private func placeBottomRight() {
        let mouse = NSEvent.mouseLocation
        guard let screen = NSScreen.screens.first(where: { $0.frame.contains(mouse) }) ?? NSScreen.main else { return }
        let visible = screen.visibleFrame
        let size = panel.frame.size
        panel.setFrameOrigin(NSPoint(x: visible.maxX - size.width - 24, y: visible.minY + 80))
    }

    @objc private func handleRefresh() { onRefresh() }
    @objc private func handleHide() { panel.orderOut(nil) }

    func show() {
        panel.sharingType = .none
        panel.makeKeyAndOrderFront(nil)
        ownWindowNumber = CGWindowID(panel.windowNumber)
    }

    func setHotkeyHint(_ label: String) {
        subtitleLabel.stringValue = "\(label) 识别鼠标所在屏幕 · 首次加载模型约 20 秒"
    }

    func setStatus(_ text: String, tone: String = "dim") {
        statusLabel.stringValue = text
        switch tone {
        case "ok": statusLabel.textColor = NSColor.systemGreen
        case "warn": statusLabel.textColor = NSColor.systemRed
        default: statusLabel.textColor = .secondaryLabelColor
        }
    }

    func showLoading() {
        clearRows()
        setStatus("识别中…")
    }

    func clearRows() {
        for view in rowsStack.arrangedSubviews {
            rowsStack.removeArrangedSubview(view)
            view.removeFromSuperview()
        }
    }

    func showMessage(_ text: String) {
        clearRows()
        let label = NSTextField(wrappingLabelWithString: text)
        label.font = NSFont.systemFont(ofSize: 11)
        label.textColor = NSColor.systemRed
        label.preferredMaxLayoutWidth = 430
        rowsStack.addArrangedSubview(label)
        resizeToFit()
    }

    func showRows(_ rows: [(name: String, price: String, note: String)], summary: String) {
        clearRows()
        for row in rows {
            let name = NSTextField(labelWithString: row.name)
            name.font = NSFont.systemFont(ofSize: 12)
            name.lineBreakMode = .byTruncatingTail
            let price = NSTextField(labelWithString: row.price)
            price.font = NSFont.monospacedDigitSystemFont(ofSize: 13, weight: .semibold)
            price.textColor = NSColor(calibratedRed: 0.85, green: 0.70, blue: 0.36, alpha: 1)
            price.alignment = .right
            let line = NSStackView(views: [name, NSView(), price])
            line.orientation = .horizontal
            line.spacing = 8
            line.widthAnchor.constraint(equalToConstant: 440).isActive = true
            rowsStack.addArrangedSubview(line)
            if !row.note.isEmpty {
                let note = NSTextField(labelWithString: row.note)
                note.font = NSFont.systemFont(ofSize: 9)
                note.textColor = .tertiaryLabelColor
                rowsStack.addArrangedSubview(note)
            }
        }
        setStatus(summary, tone: "ok")
        resizeToFit()
    }

    private func resizeToFit() {
        panel.layoutIfNeeded()
        let fitting = panel.contentView?.fittingSize ?? NSSize(width: 470, height: 260)
        let height = max(180, fitting.height)
        var frame = panel.frame
        frame.size = NSSize(width: 470, height: height)
        frame.origin.y = (panel.frame.origin.y + panel.frame.height) - height
        panel.setFrame(frame, display: true, animate: false)
    }
}

// MARK: - 热键

struct HotkeySpec {
    let keyCode: UInt32
    let modifiers: UInt32
    let label: String
}

private let hotkeyKeyCodes: [Character: UInt32] = {
    let pairs: [(Character, Int)] = [
        ("A", kVK_ANSI_A), ("B", kVK_ANSI_B), ("C", kVK_ANSI_C), ("D", kVK_ANSI_D),
        ("E", kVK_ANSI_E), ("F", kVK_ANSI_F), ("G", kVK_ANSI_G), ("H", kVK_ANSI_H),
        ("I", kVK_ANSI_I), ("J", kVK_ANSI_J), ("K", kVK_ANSI_K), ("L", kVK_ANSI_L),
        ("M", kVK_ANSI_M), ("N", kVK_ANSI_N), ("O", kVK_ANSI_O), ("P", kVK_ANSI_P),
        ("Q", kVK_ANSI_Q), ("R", kVK_ANSI_R), ("S", kVK_ANSI_S), ("T", kVK_ANSI_T),
        ("U", kVK_ANSI_U), ("V", kVK_ANSI_V), ("W", kVK_ANSI_W), ("X", kVK_ANSI_X),
        ("Y", kVK_ANSI_Y), ("Z", kVK_ANSI_Z),
        ("0", kVK_ANSI_0), ("1", kVK_ANSI_1), ("2", kVK_ANSI_2), ("3", kVK_ANSI_3),
        ("4", kVK_ANSI_4), ("5", kVK_ANSI_5), ("6", kVK_ANSI_6), ("7", kVK_ANSI_7),
        ("8", kVK_ANSI_8), ("9", kVK_ANSI_9),
    ]
    var map: [Character: UInt32] = [:]
    for (character, code) in pairs { map[character] = UInt32(code) }
    return map
}()

/// 解析 `--hotkey ctrl+alt+t`；修饰键至少一个，主键支持字母、数字、Space、Enter。
func parseHotkey(_ raw: String) -> HotkeySpec? {
    let parts = raw.lowercased().split(separator: "+").map(String.init)
    guard parts.count >= 2, let keyName = parts.last else { return nil }
    var modifiers: UInt32 = 0
    var labels: [String] = []
    for part in parts.dropLast() {
        switch part {
        case "ctrl", "control": modifiers |= UInt32(controlKey); labels.append("Ctrl")
        case "alt", "option", "opt": modifiers |= UInt32(optionKey); labels.append("Alt")
        case "shift": modifiers |= UInt32(shiftKey); labels.append("Shift")
        case "cmd", "command": modifiers |= UInt32(cmdKey); labels.append("Cmd")
        default: return nil
        }
    }
    guard modifiers != 0 else { return nil }
    if keyName.count == 1, let character = keyName.uppercased().first, let code = hotkeyKeyCodes[character] {
        return HotkeySpec(keyCode: code, modifiers: modifiers, label: (labels + [String(character)]).joined(separator: "+"))
    }
    switch keyName {
    case "space": return HotkeySpec(keyCode: UInt32(kVK_Space), modifiers: modifiers, label: (labels + ["Space"]).joined(separator: "+"))
    case "enter", "return": return HotkeySpec(keyCode: UInt32(kVK_Return), modifiers: modifiers, label: (labels + ["Enter"]).joined(separator: "+"))
    default: return nil
    }
}

// MARK: - 应用

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var overlay: OverlayController!
    private var index: ItemIndex!
    private var hotKeyRef: EventHotKeyRef?
    private var busy = false
    private var itemsPath: String = ""
    private var hotkey = HotkeySpec(keyCode: UInt32(kVK_ANSI_R), modifiers: UInt32(controlKey | optionKey), label: "Ctrl+Alt+R")

    func applicationDidFinishLaunching(_ notification: Notification) {
        itemsPath = resolveItemsPath()
        do {
            index = try ItemIndex.load(path: itemsPath)
        } catch {
            NSAlert(error: error).runModal()
            NSApp.terminate(nil)
            return
        }

        if let hotkeyIndex = CommandLine.arguments.firstIndex(of: "--hotkey"), hotkeyIndex + 1 < CommandLine.arguments.count {
            if let parsed = parseHotkey(CommandLine.arguments[hotkeyIndex + 1]) {
                hotkey = parsed
            } else {
                FileHandle.standardError.write("无法解析 --hotkey，使用默认 Ctrl+Alt+R\n".data(using: .utf8)!)
            }
        }

        overlay = OverlayController(onRefresh: { [weak self] in self?.refresh() })
        overlay.setHotkeyHint(hotkey.label)
        if CGPreflightScreenCaptureAccess() {
            overlay.setStatus("待命：奖励界面按 \(hotkey.label) 识别")
        } else {
            overlay.setStatus("录屏未授权：系统设置勾选后退出重开", tone: "warn")
        }
        installHotkey()
        installEscMonitor()
    }

    private func resolveItemsPath() -> String {
        let args = CommandLine.arguments
        if let index = args.firstIndex(of: "--items"), index + 1 < args.count {
            return args[index + 1]
        }
        if let resource = Bundle.main.path(forResource: "items", ofType: "json") {
            return resource
        }
        let cwd = FileManager.default.currentDirectoryPath
        return "\(cwd)/apps/overlay/data/items.json"
    }

    private func installHotkey() {
        var eventType = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        let handler: EventHandlerUPP = { _, _, _ in
            DispatchQueue.main.async { (NSApp.delegate as? AppDelegate)?.refresh() }
            return noErr
        }
        InstallEventHandler(GetApplicationEventTarget(), handler, 1, &eventType, nil, nil)
        let hotKeyID = EventHotKeyID(signature: OSType(0x564C4E53), id: 1)
        let status = RegisterEventHotKey(
            hotkey.keyCode,
            hotkey.modifiers,
            hotKeyID,
            GetApplicationEventTarget(),
            0,
            &hotKeyRef
        )
        if status != noErr {
            overlay.setStatus("热键不可用（\(hotkey.label) 被占用），用 --hotkey ctrl+alt+t 换一个", tone: "warn")
        }
    }

    private func installEscMonitor() {
        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            if event.keyCode == 53 { self?.overlay.panel.orderOut(nil); return nil }
            return event
        }
    }

    func refresh() {
        if busy { return }
        busy = true
        overlay.showLoading()
        overlay.show()
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            defer { DispatchQueue.main.async { self.busy = false } }
            do {
                let image = try captureScreen()
                let result = try analyze(image: image, index: self.index, withPrices: true)
                DispatchQueue.main.async {
                    if result.matches.isEmpty {
                        self.overlay.showMessage("未识别到奖励物品。确认：奖励界面是否已出现、游戏是否窗口化/无边框、屏幕录制权限是否已给。")
                        self.overlay.setStatus("未匹配到物品", tone: "warn")
                        return
                    }
                    var rows: [(name: String, price: String, note: String)] = []
                    var total = 0
                    for match in result.matches {
                        let price = result.prices[match.item.slug]
                        var priceText = "—"
                        var note = ""
                        if let price = price, let low = price.minPrice {
                            priceText = "\(low)p"
                            total += low
                            var parts: [String] = []
                            if let median = price.median { parts.append("中位 \(median)p") }
                            parts.append("在线 \(price.online)")
                            note = parts.joined(separator: " · ")
                        } else if price != nil {
                            priceText = "无在售"
                        }
                        if match.confidence != "high" {
                            note = note.isEmpty ? "识别存疑" : note + " · 识别存疑"
                        }
                        rows.append((match.item.display, priceText, note))
                    }
                    var summary = "识别 \(rows.count) 项 · " + String(format: "%.1fs", result.seconds)
                    if total > 0 { summary += " · 最低价合计 \(total)p" }
                    self.overlay.showRows(rows, summary: summary)
                }
            } catch {
                DispatchQueue.main.async {
                    self.overlay.showMessage(error.localizedDescription)
                    self.overlay.setStatus("出错了", tone: "warn")
                }
            }
        }
    }
}

// MARK: - 入口

// 写入 stdout 的日志在 GUI 模式下无意义，这里保持简单。
let arguments = CommandLine.arguments
if let imageIndex = arguments.firstIndex(of: "--image"), imageIndex + 1 < arguments.count {
    var itemsPath = "apps/overlay/data/items.json"
    if let itemsIndex = arguments.firstIndex(of: "--items"), itemsIndex + 1 < arguments.count {
        itemsPath = arguments[itemsIndex + 1]
    }
    let json = arguments.contains("--json")
    let withPrices = !arguments.contains("--no-prices")
    exit(runHeadless(imagePath: arguments[imageIndex + 1], itemsPath: itemsPath, withPrices: withPrices, json: json))
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
