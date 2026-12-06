import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  plugins: [preact()],
  // Относительные пути: одна и та же сборка работает в Tauri, на сайте (/play/app/) и на любом хостинге.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { port: 5173, strictPort: true },
  worker: { format: 'es' },
  build: { target: ['es2022', 'safari15'] },
});
