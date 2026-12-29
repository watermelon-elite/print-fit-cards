import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH || '/',
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30000 },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core'
          if (id.includes('/three/')) return 'three'
          if (id.includes('/pdf-lib/')) return 'pdf'
        },
      },
    },
  },
})
