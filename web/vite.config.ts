import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

// The policy of server/app/main.py plus the two trackers. frame-ancestors only works as a header.
const CSP = [
  "default-src 'none'",
  "script-src 'self' https://gc.zgo.at https://static.cloudflareinsights.com",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data: https://etoledo.goatcounter.com",
  "connect-src 'self' https://etoledo.goatcounter.com https://cloudflareinsights.com",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Web demo only. GitHub Pages can't send headers, so they are in the page. Trackers as in overrides/main.html. */
const webDemo: Plugin = {
  name: 'web-demo',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'strict-origin' }, injectTo: 'head-prepend' },
    {
      tag: 'script',
      attrs: {
        'data-goatcounter': 'https://etoledo.goatcounter.com/count',
        async: true,
        src: 'https://gc.zgo.at/count.js',
      },
      injectTo: 'head',
    },
    {
      tag: 'script',
      attrs: {
        type: 'module',
        src: 'https://static.cloudflareinsights.com/beacon.min.js',
        'data-cf-beacon': '{"token": "e6246a41021447cfa252cd88eab3b117"}',
      },
      injectTo: 'head',
    },
  ],
}

export default defineConfig(({ mode }) => ({
  // Relative URLs: Home Assistant ingress serves the app under a random prefix.
  base: './',
  plugins: [react(), mode === 'static' && webDemo],
  build: {
    // The zxcvbn dictionaries are one large chunk, loaded only on demand.
    chunkSizeWarningLimit: 4000,
    // Fonts stay files: the CSP allows font-src 'self', not data:.
    assetsInlineLimit: 0,
  },
  server: { proxy: { '/api': 'http://127.0.0.1:8087' } },
  test: {
    environment: 'node',
    // Some tests count every possible output, which is slow in CI with coverage on.
    testTimeout: 60_000,
    coverage: {
      // Logic only. The screens and these two files need a browser: not tested, on purpose.
      include: ['src/lib/**/*.ts'],
      exclude: ['src/lib/clipboard.ts', 'src/lib/theme.ts'],
      reporter: ['text', 'lcovonly'],
    },
  },
}))
