import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    fs: {
      allow: [
        fileURLToPath(new URL('.', import.meta.url)),
        ...['docs', 'CHANGELOG.md', 'README.md'].map((path) =>
          fileURLToPath(new URL('../' + path, import.meta.url)),
        ),
      ],
    },
  },
});
