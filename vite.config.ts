import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Gilt nur im Build, da der Entwicklungsserver Inline-Skripte braucht.
const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "connect-src 'self'",
  "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'",
].join('; ')
const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
})

export default defineConfig({
  base: './',
  // Optionale Zusätze von jsPDF (HTML und SVG einlesen) werden nicht gebraucht.
  resolve: { alias: Object.fromEntries(['html2canvas', 'dompurify', 'canvg'].map((m) => [m, fileURLToPath(new URL('./src/export/empty.ts', import.meta.url))])) },
  build: { chunkSizeWarningLimit: 1500, modulePreload: { polyfill: false } },
  plugins: [
    react(),
    tailwindcss(),
    csp(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['theme.js', 'icons/apple-touch-icon.png', 'icons/icon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,ttf}'], maximumFileSizeToCacheInBytes: 4_000_000 },
      manifest: {
        name: 'Finanzen', short_name: 'Finanzen', lang: 'de',
        description: 'Einnahmen, Fixkosten, Budgets und Vermögen – nur auf deinem Gerät.',
        display: 'standalone', start_url: './', scope: './', background_color: '#f4f5f2', theme_color: '#f4f5f2',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
})
