/// <reference types="vite/client" />

declare interface Window {
  electron?: import('@electron-toolkit/preload').ElectronApi
  api: {
    saveSettings: (settings: Record<string, unknown>) => Promise<{ success: boolean }>
    getSettings: () => Promise<{
      workDuration: number
      restDuration: number
      autoStart: boolean
      restBackgroundImage: string | null
    }>
    startRestNow: () => void
    isResting: () => Promise<boolean>
    closeSettingsWindow: () => void
    setAutoStart: (enabled: boolean) => Promise<{ success: boolean }>
    uploadRestImage: () => Promise<{
      success: boolean
      canceled?: boolean
      path?: string
      error?: string
    }>
    deleteRestImage: () => Promise<{ success: boolean }>
    getRestImage: () => Promise<{ success: boolean; url: string | null; error?: string }>
    resetTimer: () => Promise<{ success: boolean }>
    getWorkElapsed: () => Promise<number>
    onStartCountdown: (callback: (count: number) => void) => void
    onCountdownTick: (callback: (count: number) => void) => void
  }
}
