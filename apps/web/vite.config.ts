import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

import { fakeApi } from './dev/fake-api.ts'

// One site, a page per game: each folder has its own index.html and entry.
const page = (path: string) => resolve(import.meta.dirname, path)

export default defineConfig(({ mode }) => ({
  base: '/day26/',
  build: {
    outDir: 'dist/day26',
    rollupOptions: {
      input: {
        home: page('index.html'),
        flash: page('flash/index.html'),
        pub: page('pub/index.html'),
        'anal-friends': page('anal-friends/index.html'),
      },
    },
  },
  server: {
    proxy: mode === 'fake' ? undefined : { '/day26/api': 'http://localhost:8787' },
  },
  plugins: [vue(), ...(mode === 'fake' ? [fakeApi()] : [])],
  optimizeDeps: { exclude: ['@day26/shared'] },
  test: { environment: 'jsdom' },
}))
