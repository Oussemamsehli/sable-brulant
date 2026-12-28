import { defineConfig } from 'vite';
import { recordingsPlugin } from './scripts/recordings-plugin.mjs';

export default defineConfig({
  plugins: [recordingsPlugin()],
  server: { port: 5183, strictPort: true },
});
