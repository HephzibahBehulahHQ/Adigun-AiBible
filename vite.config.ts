import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {previewAccountPlugin} from './scripts/preview-account-plugin.mjs';
export default defineConfig({
  base: '/',
  define: {'import.meta.env.VITE_PRODUCT_ACCOUNTS':JSON.stringify('true')},
  plugins: [react(),previewAccountPlugin()],
  server: { host: '0.0.0.0', allowedHosts: true },
  build: { target: 'es2022', sourcemap: false }
});
