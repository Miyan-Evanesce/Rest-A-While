<template>
  <div class="rest-overlay">
    <!-- 用户上传的背景图 -->
    <img v-if="bgImageUrl" :src="bgImageUrl" class="user-bg" alt="背景" />
    <!-- 默认渐变背景 -->
    <div v-else class="default-bg"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

const bgImageUrl = ref('')
const remainingSeconds = ref(0)
let countdownTimer: ReturnType<typeof setInterval> | null = null

function restoreCursor(): void {
  document.body.style.cursor = 'default'
}

onMounted(async () => {
  try {
    const settings = await window.api.getSettings()
    const totalSecs = (settings.restDuration || 10) * 60
    remainingSeconds.value = totalSecs

    if (settings.restBackgroundImage) {
      const result = await window.api.getRestImage()
      if (result.success && result.url) {
        bgImageUrl.value = result.url
      }
    }

    // 静默倒计时，到 0 时立刻恢复鼠标
    countdownTimer = setInterval(() => {
      if (remainingSeconds.value > 0) {
        remainingSeconds.value--
        if (remainingSeconds.value === 0) {
          restoreCursor()
          clearInterval(countdownTimer!)
          countdownTimer = null
        }
      }
    }, 1000)
  } catch (err) {
    console.error('[RestOverlay] error:', err)
  }
})

onUnmounted(() => {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
})
</script>

<style scoped>
.rest-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 9999;
  overflow: hidden;
  background-color: #1a1a2e;
  cursor: none;
}

.default-bg {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(135deg, #0f2027, #203a43, #2c5364);
  z-index: 0;
}

.user-bg,
img.user-bg {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 0;
}
</style>
