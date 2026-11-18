import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  esbuild: { jsx: 'automatic' },
  build: { rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
  server: { proxy: { '/api': 'http://127.0.0.1:4174' } },
  preview: { proxy: { '/api': 'http://127.0.0.1:4174' } },
});
