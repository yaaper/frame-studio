import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: { build: { externalizeDeps: false, rollupOptions: { input: 'src/main/index.ts', output: { format: 'es' } } } },
  // The window runs sandboxed, and a sandboxed preload has to be one CommonJS file.
  preload: { build: { externalizeDeps: false, rollupOptions: { input: 'src/preload/index.ts', output: { format: 'cjs', entryFileNames: '[name].cjs' } } } },
  renderer: { root: 'src/renderer', plugins: [react()], build: { rollupOptions: { input: 'src/renderer/index.html' }, assetsInlineLimit: 0 } }
})
