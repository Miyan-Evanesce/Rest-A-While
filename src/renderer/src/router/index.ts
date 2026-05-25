import { createRouter, createWebHashHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/settings',
    name: 'Settings',
    component: () => import('../views/SettingsView.vue')
  },
  {
    path: '/rest-overlay',
    name: 'RestOverlay',
    component: () => import('../views/RestOverlayView.vue')
  },
  {
    path: '/pre-rest-hint',
    name: 'PreRestHint',
    component: () => import('../views/PreRestHintView.vue')
  },
  {
    path: '/',
    redirect: '/settings'
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export default router
