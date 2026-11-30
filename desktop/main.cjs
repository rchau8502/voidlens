// VoidLens 桌面壳：托盘常驻 + 全局热键 + 无边框速查面板。
// 只是网页的容器：不读取游戏内存、不注入、不模拟输入。
// 用法：electron . [--panel]（--panel 启动即打开速查面板）；环境变量 VOIDLENS_URL / VOIDLENS_LOCAL=1。
const { app, BrowserWindow, Menu, Tray, globalShortcut, shell, nativeImage, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')

app.setName('VoidLens')
const BASE_URL = process.env.VOIDLENS_URL || (process.env.VOIDLENS_LOCAL === '1' ? 'http://localhost:3000' : 'https://voidlens.vercel.app')
const PANEL_SHORTCUT = 'CommandOrControl+Alt+V'
const MAIN_SHORTCUT = 'CommandOrControl+Alt+M'

let mainWindow = null
let panelWindow = null
let tray = null
let quitting = false

const statePath = () => path.join(app.getPath('userData'), 'window-state.json')

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(statePath(), 'utf8'))
  } catch {
    return {}
  }
}

function saveState() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const bounds = mainWindow.getNormalBounds()
  try {
    fs.mkdirSync(path.dirname(statePath()), { recursive: true })
    fs.writeFileSync(statePath(), JSON.stringify(bounds))
  } catch {
    // 记不住窗口位置不影响使用
  }
}

function harden(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(BASE_URL)) event.preventDefault()
  })
}

function createMainWindow() {
  const saved = loadState()
  mainWindow = new BrowserWindow({
    width: saved.width || 1280,
    height: saved.height || 860,
    x: saved.x,
    y: saved.y,
    minWidth: 980,
    minHeight: 640,
    title: 'VoidLens · 虚空透镜',
    backgroundColor: '#0a0c10',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  harden(mainWindow)
  mainWindow.loadURL(BASE_URL)
  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.on('close', (event) => {
    saveState()
    if (!quitting) {
      event.preventDefault()
      mainWindow.hide()
    }
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function createPanelWindow() {
  if (panelWindow && !panelWindow.isDestroyed()) return panelWindow
  const { workArea } = screen.getPrimaryDisplay()
  const width = 420
  const height = 660
  panelWindow = new BrowserWindow({
    width,
    height,
    x: workArea.x + workArea.width - width - 24,
    y: workArea.y + 64,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    title: 'VoidLens 速查',
    backgroundColor: '#0a0c10',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  harden(panelWindow)
  panelWindow.setAlwaysOnTop(true, 'screen-saver')
  panelWindow.loadURL(`${BASE_URL}/?panel=1`)
  panelWindow.webContents.on('did-finish-load', () => {
    // 无边框窗口：顶部留一条可拖动的空白区，Esc 收起
    void panelWindow.webContents.insertCSS(
      'body::before{content:"";position:fixed;top:0;left:0;right:0;height:26px;-webkit-app-region:drag;z-index:99999}',
    )
  })
  panelWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'Escape') {
      event.preventDefault()
      panelWindow.hide()
    }
  })
  panelWindow.on('blur', () => {
    if (panelWindow && !panelWindow.isDestroyed()) panelWindow.hide()
  })
  panelWindow.on('closed', () => {
    panelWindow = null
  })
  return panelWindow
}

function togglePanel() {
  const panel = createPanelWindow()
  if (panel.isVisible()) {
    panel.hide()
    return
  }
  panel.show()
  panel.focus()
}

function toggleMain() {
  if (!mainWindow) {
    createMainWindow()
    return
  }
  if (mainWindow.isVisible()) {
    mainWindow.hide()
  } else {
    mainWindow.show()
    mainWindow.focus()
  }
}

function buildTray() {
  const iconPath = path.join(__dirname, 'assets', process.platform === 'darwin' ? 'trayTemplate.png' : 'trayTemplate@2x.png')
  const image = nativeImage.createFromPath(iconPath)
  if (process.platform === 'darwin') image.setTemplateImage(true)
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image)
  tray.setToolTip('VoidLens · 虚空透镜')
  const menu = Menu.buildFromTemplate([
    { label: '打开主窗口', accelerator: MAIN_SHORTCUT, click: () => { toggleMain(); mainWindow?.show() } },
    { label: '速查面板', accelerator: PANEL_SHORTCUT, click: togglePanel },
    { type: 'separator' },
    { label: '在浏览器打开', click: () => shell.openExternal(BASE_URL) },
    { label: `当前地址：${BASE_URL}`, enabled: false },
    { type: 'separator' },
    { label: '退出 VoidLens', click: () => { quitting = true; app.quit() } },
  ])
  tray.setContextMenu(menu)
  if (process.platform !== 'darwin') tray.on('click', toggleMain)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      mainWindow.show()
      mainWindow.focus()
    } else {
      createMainWindow()
    }
  })

  app.whenReady().then(() => {
    createMainWindow()
    buildTray()
    if (process.argv.includes('--panel')) togglePanel()
    globalShortcut.register(PANEL_SHORTCUT, togglePanel)
    globalShortcut.register(MAIN_SHORTCUT, toggleMain)
    app.on('activate', () => {
      if (!mainWindow) createMainWindow()
      else mainWindow.show()
    })
  })

  app.on('before-quit', () => {
    quitting = true
  })

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
  })

  app.on('window-all-closed', () => {
    // 托盘常驻，不在这里退出；退出走托盘菜单或 Cmd+Q
  })
}
