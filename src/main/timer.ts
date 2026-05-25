import { ipcMain, BrowserWindow, app, dialog } from 'electron'
import { promises as fs } from 'fs'
import path from 'path'
import { getSettings, saveSettings as save, type RelaxSettings, getImageStorageDir } from './store'
import { showRestOverlay, closeRestOverlay, showPreRestHint, closePreRestHint } from './restWindow'

let workTimer: ReturnType<typeof setTimeout> | null = null
let preRestTimer: ReturnType<typeof setTimeout> | null = null
let restTimer: ReturnType<typeof setTimeout> | null = null
let isResting = false
let onRestCompleteCallback: (() => void) | null = null
let workStartTime = 0
let timerGeneration = 0

function clearWorkTimer(): void {
  if (workTimer) {
    clearTimeout(workTimer)
    workTimer = null
  }
}

function clearPreRestTimer(): void {
  if (preRestTimer) {
    clearTimeout(preRestTimer)
    preRestTimer = null
  }
}

function clearRestTimer(): void {
  if (restTimer) {
    clearTimeout(restTimer)
    restTimer = null
  }
}

function clearAllTimers(): void {
  clearWorkTimer()
  clearPreRestTimer()
  clearRestTimer()
}

/**
 * 启动工作计时器
 */
function startWorkTimer(): void {
  clearWorkTimer()

  const settings = getSettings()
  const workDuration = settings.workDuration || 50
  const workMs = workDuration * 60 * 1000
  const generation = ++timerGeneration

  // 记录工作开始时间
  workStartTime = Date.now()

  console.log(
    `[Timer] Work started: ${workDuration}min, will show pre-rest hint at ${new Date(Date.now() + workMs).toLocaleTimeString()}`
  )

  workTimer = setTimeout(() => {
    workTimer = null
    // 先显示倒计时预览提示，等窗口真正显示后再开始10秒倒计时
    showPreRestHint()
      .then(() => {
        if (generation !== timerGeneration || isResting) {
          closePreRestHint()
          return
        }

        preRestTimer = setTimeout(() => {
          preRestTimer = null
          if (generation !== timerGeneration || isResting) return
          closePreRestHint()
          startRestMode()
        }, 10000) // 10秒缓冲时间（从窗口显示后开始计算）
      })
      .catch((error) => {
        console.error('[Timer] Failed to show pre-rest hint:', error)
        if (generation === timerGeneration && !isResting) {
          startRestMode()
        }
      })
  }, workMs)
}

/**
 * 进入休息模式：显示全屏覆盖层
 */
function startRestMode(): void {
  if (isResting) return

  timerGeneration++
  clearWorkTimer()
  clearPreRestTimer()
  isResting = true
  workStartTime = 0

  showRestOverlay()

  const settings = getSettings()
  const restDuration = settings.restDuration || 10
  const restMs = restDuration * 60 * 1000
  restTimer = setTimeout(() => {
    restTimer = null
    closeRestAndResumeWork()
  }, restMs)
}

/**
 * 关闭休息覆盖层并恢复工作计时
 */
function closeRestAndResumeWork(): void {
  if (!isResting) return

  clearRestTimer()
  isResting = false
  closeRestOverlay()

  if (onRestCompleteCallback) {
    onRestCompleteCallback()
    onRestCompleteCallback = null
  }

  // 重新开始下一个工作周期
  startWorkTimer()
}

/**
 * 重置计时器（设置变更时调用）
 */
export function resetTimer(): void {
  stopTimer()
  startWorkTimer()
}

/**
 * 完全停止计时器（应用退出时调用，不会重新开始工作计时）
 */
export function stopTimer(): void {
  timerGeneration++
  clearAllTimers()
  workStartTime = 0

  // 关闭预览提示窗口（如果正在显示）
  closePreRestHint()

  if (isResting) {
    isResting = false
  }

  closeRestOverlay()
}

/**
 * 立即开始休息（从托盘菜单触发）
 */
export function startRestNow(): void {
  timerGeneration++
  clearWorkTimer()
  clearPreRestTimer()
  closePreRestHint()

  if (!isResting) {
    startRestMode()
  }
}

/**
 * 初始化 IPC 处理器
 */
export function initIpcHandlers(): void {
  // 保存设置
  ipcMain.handle('save-settings', (_, settings: Record<string, unknown>) => {
    save(settings as Partial<RelaxSettings>)
    resetTimer()
    return { success: true }
  })

  // 获取设置
  ipcMain.handle('get-settings', () => {
    return getSettings()
  })

  // 立即休息
  ipcMain.on('start-rest-now', () => {
    startRestNow()
  })

  // 获取是否正在休息
  ipcMain.handle('is-resting', () => {
    return isResting
  })

  // 关闭设置窗口
  ipcMain.on('close-settings-window', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win && !win.isDestroyed()) {
      win.destroy()
    }
  })

  // 设置开机自启
  ipcMain.handle('set-auto-start', (_, enabled: boolean) => {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: app.getPath('exe')
    })
    save({ autoStart: enabled })
    return { success: true }
  })

  // 上传休息背景图
  ipcMain.handle('upload-rest-image', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择休息背景',
      filters: [{ name: '图片文件', extensions: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'] }],
      properties: ['openFile']
    })

    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, canceled: true }
    }

    try {
      const srcPath = result.filePaths[0]
      // 确保图片目录存在
      const imgDir = getImageStorageDir()
      await fs.mkdir(imgDir, { recursive: true })

      // 复制到用户数据目录，保持原扩展名
      const ext = path.extname(srcPath)
      const destPath = path.join(imgDir, `rest-bg${ext}`)
      await fs.copyFile(srcPath, destPath)

      // 保存路径设置
      save({ restBackgroundImage: destPath })
      return { success: true, path: destPath }
    } catch (error) {
      return { success: false, error: String(error) }
    }
  })

  // 删除休息背景图
  ipcMain.handle('delete-rest-image', async () => {
    const settings = getSettings()
    if (settings.restBackgroundImage) {
      try {
        await fs.unlink(settings.restBackgroundImage)
      } catch (error) {
        console.warn('[Timer] Failed to delete rest background image:', error)
      }
    }
    save({ restBackgroundImage: null })
    return { success: true }
  })

  // 重新计时（重置工作计时器）
  ipcMain.handle('reset-timer', () => {
    resetTimer()
    return { success: true }
  })

  // 获取已工作时间（秒）
  ipcMain.handle('get-work-elapsed', () => {
    if (workStartTime === 0 || isResting) return 0
    return Math.floor((Date.now() - workStartTime) / 1000)
  })

  // 获取休息背景图（返回 base64 数据 URL）
  ipcMain.handle('get-rest-image', async () => {
    const settings = getSettings()
    if (!settings.restBackgroundImage) return { success: true, url: null }

    try {
      const ext = path.extname(settings.restBackgroundImage).toLowerCase()
      const mimeMap: Record<string, string> = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.gif': 'image/gif',
        '.bmp': 'image/bmp',
        '.webp': 'image/webp'
      }
      const mimeType = mimeMap[ext] || 'image/png'
      const data = await fs.readFile(settings.restBackgroundImage)
      const base64 = data.toString('base64')
      return { success: true, url: `data:${mimeType};base64,${base64}` }
    } catch (error) {
      return { success: false, error: String(error), url: null }
    }
  })
}

// 导出启动函数
export function startTimer(): void {
  startWorkTimer()
}
