import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // 개발 서버에서만 쓰는 프록시. 운영에서는 nginx가 같은 경로를 app:8080으로 넘긴다(ADR 0001).
      // 경로를 바꾸지 않으므로 백엔드도 /api/v1/... 그대로 받는다(api-feature1 F0).
      '/api': 'http://localhost:8080',
    },
  },
})
