import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    strictPort: false,
    watch: {
      ignored: [
        '**/*.crdownload',
        '**/*.tmp',
        '**/*.part',
        '**/*.webm',
        '**/*.mp4',
      ],
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
