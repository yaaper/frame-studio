import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src/renderer',
  plugins: [react()],
  server: { port: 5199, strictPort: true },
  build: { outDir: '../../out/window', emptyOutDir: true, assetsInlineLimit: 0, target: ['safari17', 'chrome120'] }
})
