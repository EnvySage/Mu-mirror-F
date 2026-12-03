import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { pdfResources } from './build/pdfResources.js'
import { androidArt } from './build/androidArt.js'
import appVersion from './build/appVersion.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_TARGET || 'http://127.0.0.1:9050'
  const apiUrl = new URL(apiTarget)
  const localApi = apiUrl.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(apiUrl.hostname)
  if (mode === 'android') {
    if (env.VITE_DEMO_PREVIEW === 'true' || !/^https:\/\/[^/]+\/api\/?$/.test(env.VITE_API_BASE_URL || '')) {
      throw new Error('Android builds require a real HTTPS API and VITE_DEMO_PREVIEW disabled')
    }
  }
  return {
    plugins: [
      vue(),
      pdfResources(),
      appVersion(),
      mode === 'android' && androidArt(),
      // vueDevTools 已移除：reportAllChanges/startTime 报错来自其注入的 overlay 脚本
    ],
    optimizeDeps: { include: ['pdfjs-dist', 'mammoth/mammoth.browser', 'dompurify'] },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      proxy: {
        '/api': {
          // 每台机器在 .env.local 里覆盖，不要把地址写进代码
          target: apiTarget,
          // Keep the browser-facing Host for the local, same-origin /api proxy.
          changeOrigin: !localApi,
        },
      },
    },
  }
})
