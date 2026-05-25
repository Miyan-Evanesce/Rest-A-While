import { Tray, BrowserWindow, Menu, screen, app } from 'electron'
import path from 'path'
import { startRestNow } from './timer'
import icon from '../../resources/icon.png?asset'

let appTray: Tray | null = null
let settingsWindow: BrowserWindow | null = null

const WIN_WIDTH = 300
const WIN_HEIGHT = 460

export function createTray(): Tray {
  if (appTray) return appTray

  const tray = new Tray(icon)
  appTray = tray
  tray.setToolTip('休息一刻')

  // 右键菜单（原生 Windows 菜单）
  const contextMenu = Menu.buildFromTemplate([
    {
      label: '设置',
      click: () => openSettingsWindow()
    },
    {
      label: '立即开始休息',
      click: () => {
        restoreCursorForAll()
        startRestNow()
      }
    },
    {
      label: '退出',
      click: () => {
        app.quit()
      }
    }
  ])
  tray.setContextMenu(contextMenu)

  // 左键点击 → 打开设置
  tray.on('click', () => {
    restoreCursorForAll()
    openSettingsWindow()
  })

  // 右键点击菜单弹出时恢复鼠标
  tray.on('right-click', () => {
    restoreCursorForAll()
  })

  return tray
}

// 强制所有窗口恢复鼠标可见
function restoreCursorForAll(): void {
  const allWindows = BrowserWindow.getAllWindows()
  for (const win of allWindows) {
    if (!win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
      if (!win.webContents.getURL()) continue

      win.webContents
        .executeJavaScript(
          `
        if (document.body) document.body.style.cursor = 'default';
        document.querySelectorAll('*').forEach(el => {
          if (getComputedStyle(el).cursor === 'none') el.style.cursor = 'default';
        });
      `
        )
        .catch((error) => {
          console.warn('[Tray] Failed to restore cursor:', error)
        })
    }
  }
}

// ====== 设置窗口 ======

export function openSettingsWindow(): void {
  if (settingsWindow) {
    if (settingsWindow.isDestroyed()) {
      settingsWindow = null
    } else {
      if (settingsWindow.isMinimized()) settingsWindow.restore()
      settingsWindow.focus()
      return
    }
  }

  const cursorPos = screen.getCursorScreenPoint()
  const cursorDisplay = screen.getDisplayNearestPoint(cursorPos)

  const TASKBAR_HEIGHT = 50
  let targetX = cursorPos.x - WIN_WIDTH + 20
  let targetY = cursorPos.y - WIN_HEIGHT - TASKBAR_HEIGHT

  if (targetX < cursorDisplay.bounds.x) targetX = cursorDisplay.bounds.x
  if (targetX + WIN_WIDTH > cursorDisplay.bounds.x + cursorDisplay.bounds.width)
    targetX = cursorDisplay.bounds.x + cursorDisplay.bounds.width - WIN_WIDTH
  if (targetY < cursorDisplay.bounds.y) targetY = cursorDisplay.bounds.y
  if (targetY + WIN_HEIGHT > cursorDisplay.bounds.y + cursorDisplay.bounds.height)
    targetY = cursorDisplay.bounds.y + cursorDisplay.bounds.height - WIN_HEIGHT

  const win = new BrowserWindow({
    width: WIN_WIDTH,
    height: WIN_HEIGHT,
    resizable: false,
    autoHideMenuBar: true,
    frame: false,
    transparent: true,
    show: false,
    alwaysOnTop: true,
    hasShadow: true,
    roundedCorners: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  settingsWindow = win

  let didShow = false
  let showFallbackTimer: ReturnType<typeof setTimeout> | null = null

  function clearShowFallback(): void {
    if (showFallbackTimer) {
      clearTimeout(showFallbackTimer)
      showFallbackTimer = null
    }
  }

  function showSettingsWindow(): void {
    if (didShow || win.isDestroyed()) return
    didShow = true
    clearShowFallback()

    win.setTitle('休息一刻')
    win.setPosition(Math.round(targetX), Math.round(targetY))
    win.show()
    win.focus()
    win.webContents
      .executeJavaScript(
        `
      if (document.body) document.body.style.cursor = 'default'
    `
      )
      .catch((error) => {
        console.warn('[Tray] Failed to set settings cursor:', error)
      })
  }

  win.on('closed', () => {
    clearShowFallback()
    if (settingsWindow === win) {
      settingsWindow = null
    }
  })

  if (!win.isDestroyed()) {
    win.setPosition(Math.round(targetX), Math.round(targetY))
  }

  const loadUrl = process.env['ELECTRON_RENDERER_URL']
    ? `${process.env['ELECTRON_RENDERER_URL']}#/settings`
    : undefined

  if (loadUrl) {
    win.loadURL(loadUrl)
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'), {
      hash: '/settings'
    })
  }

  win.once('ready-to-show', showSettingsWindow)
  win.webContents.once('did-finish-load', showSettingsWindow)
  win.webContents.once('did-fail-load', (_event, errorCode, errorDescription) => {
    console.error(`[Tray] Settings window failed to load: ${errorCode} ${errorDescription}`)
    showSettingsWindow()
  })
  showFallbackTimer = setTimeout(showSettingsWindow, 3000)
}
