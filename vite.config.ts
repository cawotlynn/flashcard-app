import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  build: {
    // The PDF reader is about 500 kB, but only loads when a PDF is imported
    chunkSizeWarningLimit: 600,
  },
})
