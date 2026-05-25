import Store from 'electron-store'

import { app } from 'electron'
import fs from 'fs'
import path from 'path'

export interface RelaxSettings {
  workDuration: number // 工作时长（分钟）
  restDuration: number // 休息时长（分钟）
  autoStart: boolean // 开机自启
  restBackgroundImage: string | null // 休息背景图片路径
}

const defaults: RelaxSettings = {
  workDuration: 50,
  restDuration: 10,
  autoStart: false,
  restBackgroundImage: null
}

function createSettingsStore(): Store<RelaxSettings> {
  try {
    return new Store<RelaxSettings>({ defaults })
  } catch (error) {
    const configPath = path.join(app.getPath('userData'), 'config.json')
    const backupPath = `${configPath}.broken-${Date.now()}`

    try {
      if (fs.existsSync(configPath)) {
        fs.renameSync(configPath, backupPath)
      }
    } catch (backupError) {
      console.warn('[Store] Failed to back up invalid config:', backupError)
    }

    console.warn('[Store] Invalid config was reset:', error)
    return new Store<RelaxSettings>({ defaults })
  }
}

const store = createSettingsStore()

function clampDuration(value: unknown, fallback: number, min: number, max: number): number {
  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) return fallback
  return Math.min(max, Math.max(min, Math.round(numericValue)))
}

function normalizeImagePath(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null
}

// 用户数据目录中的图片存储路径
function getImageStorageDir(): string {
  return path.join(app.getPath('userData'), 'images')
}

export function getImagePath(): string {
  return path.join(getImageStorageDir(), 'rest-bg')
}

export function getSettings(): RelaxSettings {
  return {
    workDuration: clampDuration(store.get('workDuration'), defaults.workDuration, 1, 180),
    restDuration: clampDuration(store.get('restDuration'), defaults.restDuration, 1, 60),
    autoStart: store.get('autoStart', defaults.autoStart) === true,
    restBackgroundImage: normalizeImagePath(store.get('restBackgroundImage'))
  }
}

export function saveSettings(settings: Partial<RelaxSettings>): void {
  if (settings.workDuration !== undefined)
    store.set('workDuration', clampDuration(settings.workDuration, defaults.workDuration, 1, 180))
  if (settings.restDuration !== undefined)
    store.set('restDuration', clampDuration(settings.restDuration, defaults.restDuration, 1, 60))
  if (settings.autoStart !== undefined) store.set('autoStart', settings.autoStart)
  if (settings.restBackgroundImage !== undefined)
    store.set('restBackgroundImage', normalizeImagePath(settings.restBackgroundImage))
}

export { getImageStorageDir }
