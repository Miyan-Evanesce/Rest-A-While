<template>
  <div class="pre-rest-hint">
    <span class="hint-text">辛苦啦！还有{{ countdown }}秒就休息咯！</span>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

// 倒计时数字由主进程统一管理并每秒广播，避免 focusable:false 窗口的 setInterval 被节流
const countdown = ref(10)

window.api.onStartCountdown((initialCount: number) => {
  countdown.value = initialCount
})

window.api.onCountdownTick((count: number) => {
  countdown.value = count
})
</script>

<style scoped>
.pre-rest-hint {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 9998;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.hint-text {
  font-size: 72px;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
  letter-spacing: 2px;
  text-align: center;
  max-width: 90vw;
  text-shadow:
    0 2px 8px rgba(0, 0, 0, 0.6),
    0 0 24px rgba(0, 0, 0, 0.4);
}
</style>
