import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:8080',
        ws: true,
      },
    },
  },
  // TODO: Add WASM plugin support for ludopatas-core
  // When the WASM crate is ready, integrate via:
  // - @aspect-build/rules_js or vite-plugin-wasm + vite-plugin-top-level-await
  // The wasm/bridge.ts will import the generated .wasm bindings
})
