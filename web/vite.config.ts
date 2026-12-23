import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative URLs: Home Assistant ingress serves the app under a random prefix.
  base: './',
  plugins: [react()],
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
})
