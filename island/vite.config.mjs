// Builds dist/island.js: one ES module with React + the generated LikeC4 views, used by site/app.js.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    cssCodeSplit: false,
    lib: { entry: 'island/main.jsx', formats: ['es'], fileName: () => 'island.js' },
    rollupOptions: { output: { inlineDynamicImports: true, assetFileNames: 'island[extname]' } },
  },
})
