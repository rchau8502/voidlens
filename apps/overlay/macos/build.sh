#!/bin/bash
# 构建 macOS 版本：编译 Swift 源码，打成 .app（内置物品索引）。
set -euo pipefail
cd "$(dirname "$0")"

APP="dist/VoidLensOverlay.app"
rm -rf build "$APP"
mkdir -p build "$APP/Contents/MacOS" "$APP/Contents/Resources"

swiftc -O -swift-version 5 main.swift -o build/VoidLensOverlay \
  -framework AppKit -framework Vision -framework Carbon -framework ScreenCaptureKit

cp build/VoidLensOverlay "$APP/Contents/MacOS/VoidLensOverlay"
cp ../data/items.json "$APP/Contents/Resources/items.json"

cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>VoidLensOverlay</string>
  <key>CFBundleDisplayName</key><string>VoidLens 悬浮窗</string>
  <key>CFBundleIdentifier</key><string>com.rchau8502.voidlens.overlay</string>
  <key>CFBundleExecutable</key><string>VoidLensOverlay</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.1.0</string>
  <key>CFBundleVersion</key><string>0.1.0</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST

codesign --force --deep --sign - "$APP" >/dev/null 2>&1 || true
echo "built $APP"
