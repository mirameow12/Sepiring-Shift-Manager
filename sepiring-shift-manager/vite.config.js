import { defineConfig } from 'vite';

export default defineConfig({
  // Firebase makes the main file large; that is expected for this project.
  build: { chunkSizeWarningLimit: 1000 },
});
