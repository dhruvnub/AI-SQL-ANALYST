import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import release from './vercel.json' with { type: 'json' };

const releaseHeaders = release.headers.find(rule => rule.source === '/(.*)')?.headers ?? [];

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  preview: { headers: Object.fromEntries(releaseHeaders.map(({ key, value }) => [key, value])) },
  server: {
    port: 5173,
  },
  test: {
    globals: true,
    include: ['src/test/**/*.test.ts'],
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
});
