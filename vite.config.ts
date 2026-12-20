import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  plugins: mode === 'singlefile' ? [viteSingleFile()] : [],
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
    rollupOptions:
      mode === 'singlefile'
        ? undefined
        : {
            input: {
              main: resolve(__dirname, 'index.html'),
              workbench: resolve(__dirname, 'workbench.html'),
            },
          },
  },
}));
