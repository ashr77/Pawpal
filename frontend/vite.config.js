import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The API target defaults to the normal local backend. Browser E2E tests point it at the
// isolated test backend instead (PAWPAL_API_TARGET=http://localhost:5099).
const apiTarget = process.env.PAWPAL_API_TARGET || 'http://localhost:5000';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/uploads': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});
