import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const nodeShim = path.resolve(__dirname, 'src/shims/nodeBuiltins.ts');

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: {
      os: nodeShim,
      path: nodeShim,
      util: nodeShim,
    },
  },
  define: {
    global: 'globalThis',
  },
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
  server: {
    port: 3005,
    host: true,
  },
  preview: {
    port: 3005,
    host: true,
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks: {
          meshtastic: [
            '@meshtastic/core',
            '@meshtastic/protobufs',
            '@meshtastic/transport-web-serial',
            '@meshtastic/transport-web-bluetooth',
            '@meshtastic/transport-http',
          ],
          maplibre: ['maplibre-gl'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
});
