import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const extraHosts = (process.env.VITE_ALLOWED_HOSTS || '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [react()],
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
