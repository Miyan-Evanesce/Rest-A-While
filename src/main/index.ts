import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import { createTray, openSettingsWindow } from './tray'
import { initIpcHandlers, startTimer, stopTimer } from './timer'

// 固定应用名称，防止窗口标题被重置为 "Electron"
app.setName('休息一刻')

const gotSingleInstanceLock = app.requestSingleInstanceLock()
const logFilePath = path.join(app.getPath('userData'), 'main.log')

function writeLog(message: string, error?: unknown): void {
  const details = error instanceof Error ? `${error.stack || error.message}` : String(error ?? '')
  const line = `[${new Date().toISOString()}] ${message}${details ? ` ${details}` : ''}\n`

  try {
    fs.appendFileSync(logFilePath, line)
  } catch {
    // Logging must never prevent the app from starting.
  }
}

process.on('uncaughtException', (error) => {
  writeLog('[Relax] Uncaught exception:', error)
})

process.on('unhandledRejection', (reason) => {
  writeLog('[Relax] Unhandled rejection:', reason)
})

function openSettingsWhenReady(): void {
  if (app.isReady()) {
    openSettingsWindow()
    return
  }

  app
    .whenReady()
    .then(openSettingsWindow)
    .catch((error) => {
      console.error('[Relax] Failed to open settings window:', error)
    })
}

if (!gotSingleInstanceLock) {
  writeLog('[Relax] Another instance is already running, quitting this instance.')
  app.quit()
} else {
  app.on('second-instance', () => {
    openSettingsWhenReady()
  })

  // 阻止应用关闭所有窗口时退出（因为主窗口是隐藏的，只有设置窗口和休息窗口）
  app.on('window-all-closed', () => {
    // 不调用 app.quit()，保持后台运行
  })

  // 应用准备就绪
  app
    .whenReady()
    .then(() => {
      // 设置应用用户模型 ID（Windows 任务栏显示名称）
      app.setAppUserModelId('rest-moment')

      // 创建系统托盘
      createTray()

      // 初始化 IPC 处理器
      initIpcHandlers()

      // 启动工作/休息计时循环
      startTimer()

      console.log('[Relax] Application started in background mode')
      writeLog('[Relax] Application started in background mode.')
    })
    .catch((error) => {
      writeLog('[Relax] Failed to start application:', error)
      console.error('[Relax] Failed to start application:', error)
    })

  // 应用退出前清理
  app.on('before-quit', () => {
    console.log('[Relax] Application quitting, cleaning up...')
    writeLog('[Relax] Application quitting, cleaning up.')
    stopTimer()
  })
}
