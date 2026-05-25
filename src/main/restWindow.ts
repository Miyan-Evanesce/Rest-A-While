import { BrowserWindow, globalShortcut, screen } from 'electron'
import path from 'path'

let restWindows: BrowserWindow[] = []
let preRestHintWindows: BrowserWindow[] = []
let preRestCountdownTimer: ReturnType<typeof setInterval> | null = null
let shortcutsLocked = false

const registeredShortcuts: string[] = [
  'Alt+Tab',
  'Alt+F4',
  'Super+L',
  'F11',
  'Escape',
  'Ctrl+C',
  'Ctrl+V'
]

function loadRendererRoute(win: BrowserWindow, route: string): void {
  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#${route}`)
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'), {
      hash: route
    })
  }
}

function destroyWindow(win: BrowserWindow): void {
  if (win.isDestroyed()) return

  try {
    win.removeAllListeners('close')
    win.destroy()
  } catch (error) {
    console.warn('[Rest] Failed to destroy window:', error)
  }
}

/**
 * 显示休息前倒计时提示（覆盖所有显示器）
 * 返回 Promise，在所有窗口显示完成后 resolve
 */
export function showPreRestHint(): Promise<void> {
  return new Promise((resolve) => {
    // 已有窗口则直接复用
    if (preRestHintWindows.length > 0 && !preRestHintWindows[0].isDestroyed()) {
      for (const win of preRestHintWindows) {
        if (!win.isDestroyed()) win.show()
      }
      resolve()
      return
    }

    const displays = screen.getAllDisplays()
    let readyCount = 0
    const totalDisplays = displays.length
    let countdownStarted = false

    if (totalDisplays === 0) {
      resolve()
      return
    }

    function startCountdown(): void {
      if (countdownStarted) return
      countdownStarted = true

      if (preRestCountdownTimer) {
        clearInterval(preRestCountdownTimer)
        preRestCountdownTimer = null
      }

      // 所有屏幕的窗口都已缓冲完毕，统一触发倒计时（主进程管理计时）
      for (const w of preRestHintWindows) {
        if (!w.isDestroyed()) {
          w.webContents.send('start-countdown', 10)
        }
      }

      // 主进程统一倒计时，每秒广播当前数字给所有窗口
      let count = 10
      preRestCountdownTimer = setInterval(() => {
        count--
        for (const w of preRestHintWindows) {
          if (!w.isDestroyed()) {
            w.webContents.send('countdown-tick', count)
          }
        }
        if (count <= 0 && preRestCountdownTimer) {
          clearInterval(preRestCountdownTimer)
          preRestCountdownTimer = null
        }
      }, 1000)
      resolve()
    }

    // 为每个显示器创建一个全屏透明提示窗口
    for (const display of displays) {
      const { x, y, width, height } = display.bounds

      const win = new BrowserWindow({
        x,
        y,
        width,
        height,
        show: false, // 先隐藏，等页面加载完成后再显示
        alwaysOnTop: true,
        frame: false,
        skipTaskbar: true,
        movable: false,
        resizable: false,
        minimizable: false,
        maximizable: false,
        closable: false,
        focusable: false,
        transparent: true,
        webPreferences: {
          preload: path.join(__dirname, '../preload/index.js'),
          sandbox: false,
          contextIsolation: true
        }
      })

      win.setAlwaysOnTop(true, 'screen-saver')
      win.setIgnoreMouseEvents(true)

      let didMarkReady = false
      let fallbackTimer: ReturnType<typeof setTimeout> | null = null

      function markReady(): void {
        if (didMarkReady) return
        didMarkReady = true
        if (fallbackTimer) {
          clearTimeout(fallbackTimer)
          fallbackTimer = null
        }
        if (win.isDestroyed()) return

        win.show()
        readyCount++
        if (readyCount >= totalDisplays) {
          startCountdown()
        }
      }

      // 所有窗口都 ready 后，统一显示 + 广播开始倒计时信号；加载事件和超时兜底避免窗口卡住不显示。
      win.once('ready-to-show', markReady)
      win.webContents.once('did-finish-load', markReady)
      win.webContents.once('did-fail-load', (_event, errorCode, errorDescription) => {
        console.error(`[Rest] Pre-rest hint failed to load: ${errorCode} ${errorDescription}`)
        markReady()
      })
      win.once('closed', () => {
        if (fallbackTimer) clearTimeout(fallbackTimer)
      })
      fallbackTimer = setTimeout(markReady, 3000)

      loadRendererRoute(win, '/pre-rest-hint')

      win.on('close', (e) => {
        e.preventDefault()
      })

      preRestHintWindows.push(win)
    }
  })
}

/**
 * 关闭所有休息前倒计时提示窗口
 */
export function closePreRestHint(): void {
  if (preRestCountdownTimer) {
    clearInterval(preRestCountdownTimer)
    preRestCountdownTimer = null
  }
  const windows = preRestHintWindows
  preRestHintWindows = []

  for (const win of windows) {
    if (win && !win.isDestroyed()) {
      try {
        // 先恢复鼠标事件，防止 Windows 多屏环境下光标丢失
        win.setIgnoreMouseEvents(false)
      } catch (error) {
        console.warn('[Rest] Failed to restore pre-rest mouse events:', error)
      }
      destroyWindow(win)
    }
  }
}

/**
 * 显示全屏休息覆盖层（覆盖所有显示器）
 */
export function showRestOverlay(): void {
  // 已有休息窗口则直接聚焦
  if (restWindows.length > 0 && !restWindows[0].isDestroyed()) {
    for (const win of restWindows) {
      if (!win.isDestroyed()) win.focus()
    }
    return
  }

  const displays = screen.getAllDisplays()
  console.log(`[Rest] Found ${displays.length} display(s), creating overlay windows`)

  let didLockShortcuts = false

  function lockShortcutsAfterFirstWindowShows(): void {
    if (didLockShortcuts) return
    didLockShortcuts = true
    lockSystemShortcuts()
  }

  // 为每个显示器创建一个全屏覆盖窗口
  for (const display of displays) {
    const { x, y, width, height } = display.bounds

    const win = new BrowserWindow({
      x,
      y,
      width,
      height,
      show: false, // 先隐藏，等页面加载完成后再显示（防止白屏闪烁）
      backgroundColor: '#1a1a2e', // 默认深色背景，防止白屏闪烁
      alwaysOnTop: true,
      frame: false,
      skipTaskbar: true,
      movable: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: true,
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        sandbox: false,
        contextIsolation: true
      }
    })

    // 提升到屏幕保护层级，覆盖任务栏和开始菜单
    win.setAlwaysOnTop(true, 'screen-saver')

    // 监听失焦事件，防止 Win 键/其他操作把窗口推到后面去
    win.on('blur', () => {
      if (win && !win.isDestroyed()) {
        win.setAlwaysOnTop(true, 'screen-saver')
        win.focus()
      }
    })

    let didShow = false
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null

    function showOverlayWindow(): void {
      if (didShow) return
      didShow = true
      if (fallbackTimer) {
        clearTimeout(fallbackTimer)
        fallbackTimer = null
      }
      if (win.isDestroyed()) return

      win.show()
      lockShortcutsAfterFirstWindowShows()
    }

    // 页面加载完成后才显示窗口，避免白屏闪烁；加载事件和超时兜底避免休息层卡住不显示。
    win.once('ready-to-show', showOverlayWindow)
    win.webContents.once('did-finish-load', showOverlayWindow)
    win.webContents.once('did-fail-load', (_event, errorCode, errorDescription) => {
      console.error(`[Rest] Overlay failed to load: ${errorCode} ${errorDescription}`)
      showOverlayWindow()
    })
    win.once('closed', () => {
      if (fallbackTimer) clearTimeout(fallbackTimer)
    })
    fallbackTimer = setTimeout(showOverlayWindow, 3000)

    loadRendererRoute(win, '/rest-overlay')

    win.on('close', (e) => {
      e.preventDefault()
    })

    restWindows.push(win)
  }
}

/**
 * 关闭所有休息覆盖层并解锁系统
 */
export function closeRestOverlay(): void {
  // 同时关闭预览提示窗口
  closePreRestHint()

  unlockSystemShortcuts()

  const windows = restWindows
  restWindows = []

  // 先恢复所有窗口的光标
  for (const win of windows) {
    if (win && !win.isDestroyed()) {
      try {
        win.webContents
          .executeJavaScript(
            `
          document.body.style.cursor = 'default';
          var el = document.querySelector('.rest-overlay');
          if (el) el.style.cursor = 'default';
        `
          )
          .catch((error) => {
            console.warn('[Rest] Failed to restore overlay cursor:', error)
          })
      } catch (error) {
        console.warn('[Rest] Failed to request overlay cursor restore:', error)
      }
    }
  }

  // 延迟一帧确保 JS 执行完成后再销毁
  setTimeout(() => {
    for (const win of windows) {
      if (win && !win.isDestroyed()) {
        destroyWindow(win)
      }
    }
  }, 50)
}

function lockSystemShortcuts(): void {
  if (shortcutsLocked) return

  for (const accelerator of registeredShortcuts) {
    try {
      const registered = globalShortcut.register(accelerator, () => {})
      if (!registered) {
        console.warn(`[Rest] Shortcut not registered: ${accelerator}`)
      }
    } catch (err) {
      console.error(`[Rest] Failed to register ${accelerator}:`, err)
    }
  }
  shortcutsLocked = true
  console.log('[Rest] System shortcuts locked')
}

export function unlockSystemShortcuts(): void {
  if (!shortcutsLocked) return

  globalShortcut.unregisterAll()
  shortcutsLocked = false
  console.log('[Rest] System shortcuts unlocked')
}
