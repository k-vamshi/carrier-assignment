import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backendTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8000';
const serverApiKey = process.env.SERVER_API_KEY ?? '';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: backendTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            if (serverApiKey) {
              proxyReq.setHeader('X-API-Key', serverApiKey);
            }
          });
        },
      },
    },
  },
});
