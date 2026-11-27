import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://field-theory.vercel.app',
  // three.js is lazy-loaded in its own chunk, so the size warning is expected
  vite: { build: { chunkSizeWarningLimit: 900 } },
});
