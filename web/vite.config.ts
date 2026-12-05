import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const extraHosts = (process.env.VITE_ALLOWED_HOSTS || '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'vendor-three';
          if (
            id.includes('/node_modules/viem/') ||
            id.includes('/node_modules/@noble/') ||
            id.includes('/node_modules/@scure/')
          ) {
            return 'vendor-viem';
          }
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/')
          ) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 3000,
    host: '127.0.0.1',
    ...(extraHosts.length > 0 ? { allowedHosts: extraHosts } : {}),
  },
  preview: {
    port: 3000,
    host: '127.0.0.1',
    ...(extraHosts.length > 0 ? { allowedHosts: extraHosts } : {}),
  },
});
