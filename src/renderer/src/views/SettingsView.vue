<template>
  <div class="window-frame">
    <!-- 标题栏（拖拽区域 + 关闭按钮） -->
    <div class="title-bar">
      <span class="title">休息一刻</span>
      <button class="close-btn" title="关闭" @click="handleClose">×</button>
    </div>

    <!-- 内容区 -->
    <div class="settings-body">
      <!-- 工作时长 -->
      <div class="form-group">
        <div class="work-label-row">
          <label for="workDuration">工作时长（分钟）</label>
          <ElapsedDisplay />
        </div>
        <input
          id="workDuration"
          :value="form.workDuration"
          type="number"
          min="1"
          max="180"
          class="input-field"
          @change="onWorkChange"
        />
      </div>

      <!-- 休息时长 -->
      <div class="form-group">
        <label for="restDuration">休息时长（分钟）</label>
        <input
          id="restDuration"
          :value="form.restDuration"
          type="number"
          min="1"
          max="60"
          class="input-field"
          @change="onRestChange"
        />
      </div>

      <!-- 休息背景图 -->
      <div class="form-group form-group-row">
        <label>休息背景图</label>
        <div v-if="!form.restBackgroundImage" class="upload-btn" @click="handleUploadImage">
          上传
        </div>
        <div v-else class="uploaded-status">
          <span class="status-text">已上传</span>
          <button class="delete-btn-small" @click="handleDeleteImage">删除</button>
        </div>
      </div>

      <!-- 开机自启 -->
      <div class="form-group form-group-row">
        <label>开机自启</label>
        <div class="toggle-group">
          <button
            class="toggle-btn"
            :class="{ active: !form.autoStart }"
            @click="onAutoStartChange(false)"
          >
            否
          </button>
          <button
            class="toggle-btn"
            :class="{ active: form.autoStart }"
            @click="onAutoStartChange(true)"
          >
            是
          </button>
        </div>
      </div>

      <!-- 重新计时 -->
      <div class="form-group form-group-row">
        <label></label>
        <button class="reset-timer-btn" @click="handleResetTimer">重新计时</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'

interface SettingsForm {
  workDuration: number
  restDuration: number
  autoStart: boolean
  restBackgroundImage: string | null
}

const form = reactive<SettingsForm>({
  workDuration: 50,
  restDuration: 10,
  autoStart: false,
  restBackgroundImage: null
})

function handleClose(): void {
  window.api.closeSettingsWindow()
}

function normalizeDurationInput(input: HTMLInputElement, min: number, max: number): number {
  const rawValue = Number(input.value)
  const nextValue = Number.isFinite(rawValue) ? Math.round(rawValue) : min
  const normalizedValue = Math.min(max, Math.max(min, nextValue))
  input.value = String(normalizedValue)
  return normalizedValue
}

onMounted(async () => {
  try {
    const settings = await window.api.getSettings()
    form.workDuration = settings.workDuration || 50
    form.restDuration = settings.restDuration || 10
    form.autoStart = settings.autoStart || false
    form.restBackgroundImage = settings.restBackgroundImage || null
  } catch (error) {
    console.error('Failed to load settings:', error)
  }
})

async function onWorkChange(e: Event): Promise<void> {
  const val = normalizeDurationInput(e.target as HTMLInputElement, 1, 180)
  if (val !== form.workDuration) {
    form.workDuration = val
    await window.api.saveSettings({ workDuration: val, restDuration: form.restDuration })
  }
}

async function onRestChange(e: Event): Promise<void> {
  const val = normalizeDurationInput(e.target as HTMLInputElement, 1, 60)
  if (val !== form.restDuration) {
    form.restDuration = val
    await window.api.saveSettings({ workDuration: form.workDuration, restDuration: val })
  }
}

async function onAutoStartChange(val: boolean): Promise<void> {
  if (val !== form.autoStart) {
    form.autoStart = val
    await window.api.setAutoStart(val)
  }
}

async function handleUploadImage(): Promise<void> {
  const result = await window.api.uploadRestImage()
  if (result.success && result.path) {
    form.restBackgroundImage = result.path
  }
}

async function handleDeleteImage(): Promise<void> {
  await window.api.deleteRestImage()
  form.restBackgroundImage = null
}

async function handleResetTimer(): Promise<void> {
  await window.api.resetTimer()
}
</script>

<!-- 独立的正计时组件，隔离渲染不影响表单 -->
<script lang="ts">
import { ref, computed, onMounted, onUnmounted, h } from 'vue'

export const ElapsedDisplay = {
  name: 'ElapsedDisplay',
  setup() {
    const elapsedSeconds = ref(0)
    let timer: ReturnType<typeof setInterval> | null = null

    const text = computed(() => {
      const m = Math.floor(elapsedSeconds.value / 60)
      const s = elapsedSeconds.value % 60
      return `已工作：${m}分${String(s).padStart(2, '0')}秒`
    })

    async function tick(): Promise<void> {
      try {
        elapsedSeconds.value = await window.api.getWorkElapsed()
      } catch {
        // 设置窗口关闭或主进程退出时可能短暂失败，忽略本次轮询即可。
      }
    }

    onMounted(() => {
      tick()
      timer = setInterval(tick, 1000)
    })

    onUnmounted(() => {
      if (timer) clearInterval(timer)
    })

    return () => h('span', { class: 'elapsed-time' }, text.value)
  }
}
</script>

<style scoped>
.window-frame {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border-radius: 14px;
  overflow: hidden;
  box-shadow:
    0 4px 16px rgba(0, 0, 0, 0.1),
    0 1px 4px rgba(0, 0, 0, 0.06);
}

/* ====== 标题栏 ====== */
.title-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: #f7f8fa;
  border-bottom: 1px solid #eee;
  -webkit-app-region: drag;
  user-select: none;
}

.title {
  font-size: 13px;
  font-weight: 600;
  color: #555;
}

.close-btn {
  -webkit-app-region: no-drag;
  width: 26px;
  height: 26px;
  border: none;
  background: transparent;
  border-radius: 6px;
  font-size: 18px;
  line-height: 1;
  color: #999;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.close-btn:hover {
  background: #e81123;
  color: white;
}

/* ====== 内容区 ====== */
.settings-body {
  flex: 1;
  padding: 18px 20px 16px;
  overflow: hidden;
}

.form-group {
  margin-bottom: 13px;
}

.form-group:last-of-type {
  margin-bottom: 6px;
}

.form-group label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: #555;
  margin-bottom: 6px;
}

/* 已工作时间 */
.work-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.work-label-row label {
  margin-bottom: 0;
}

.elapsed-time {
  font-size: 13px;
  font-weight: 600;
  color: #999;
  white-space: nowrap;
}

/* 开机自启行内布局 */
.form-group-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.form-group-row label {
  margin-bottom: 0;
}

.toggle-group {
  display: flex;
  gap: 6px;
}

.toggle-btn {
  padding: 5px 16px;
  border: 1.5px solid #e0e3e8;
  border-radius: 8px;
  background: #fafbfc;
  color: #555;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.toggle-btn:hover {
  border-color: #d0d5dd;
  background: #f5f6f8;
}

.toggle-btn.active {
  border-color: #c8ccd2;
  background: #ffffff;
  color: #333333;
  font-weight: 600;
  box-shadow:
    0 1px 4px rgba(0, 0, 0, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.6);
}

.input-field {
  width: 100%;
  padding: 9px 12px;
  border: 1.5px solid #e0e3e8;
  border-radius: 8px;
  font-size: 15px;
  box-sizing: border-box;
  background: #fafbfc;
  transition: border-color 0.2s;
}

.input-field:focus {
  outline: none;
  border-color: #4a90d9;
  background: #fff;
}

/* ====== 上传图片 ====== */
.upload-btn {
  padding: 5px 16px;
  border: 1.5px solid #e0e3e8;
  border-radius: 8px;
  background: #fafbfc;
  color: #555;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.upload-btn:hover {
  border-color: #c8ccd2;
  background: #ffffff;
  color: #333333;
  font-weight: 600;
  box-shadow:
    0 1px 4px rgba(0, 0, 0, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.6);
}

.uploaded-status {
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-text {
  font-size: 13px;
  color: #333333;
  font-weight: 600;
}

.delete-btn-small {
  padding: 5px 16px;
  border: 1.5px solid #e0e3e8;
  border-radius: 8px;
  background: #fafbfc;
  color: #555;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.delete-btn-small:hover {
  border-color: #c8ccd2;
  background: #ffffff;
  color: #333333;
  font-weight: 600;
  box-shadow:
    0 1px 4px rgba(0, 0, 0, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.6);
}

/* ====== 重新计时 ====== */
.reset-timer-btn {
  flex: 1;
  padding: 6px 16px;
  border: 1.5px solid #c8ccd2;
  border-radius: 8px;
  background: #ffffff;
  color: #333333;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
  box-shadow:
    0 1px 4px rgba(0, 0, 0, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.6);
}

.reset-timer-btn:hover {
  background: #f5f6f8;
  box-shadow:
    0 2px 8px rgba(0, 0, 0, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.7);
}

.reset-timer-btn:active {
  transform: scale(0.97);
}
</style>
