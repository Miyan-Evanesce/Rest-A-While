import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI, type ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: typeof api
  }
}

const api = {
  saveSettings: (settings: Record<string, unknown>) =>
    ipcRenderer.invoke('save-settings', settings),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  startRestNow: () => ipcRenderer.send('start-rest-now'),
  isResting: () => ipcRenderer.invoke('is-resting'),
  closeSettingsWindow: () => ipcRenderer.send('close-settings-window'),
  setAutoStart: (enabled: boolean) => ipcRenderer.invoke('set-auto-start', enabled),
  uploadRestImage: () => ipcRenderer.invoke('upload-rest-image'),
  deleteRestImage: () => ipcRenderer.invoke('delete-rest-image'),
  getRestImage: () => ipcRenderer.invoke('get-rest-image'),
  resetTimer: () => ipcRenderer.invoke('reset-timer'),
  getWorkElapsed: () => ipcRenderer.invoke('get-work-elapsed'),
  onStartCountdown: (callback: (count: number) => void) => {
    ipcRenderer.on('start-countdown', (_event, count) => callback(count))
  },
  onCountdownTick: (callback: (count: number) => void) => {
    ipcRenderer.on('countdown-tick', (_event, count) => callback(count))
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  window.electron = electronAPI
  window.api = api
}
