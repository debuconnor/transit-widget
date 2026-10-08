/// <reference types="node" />
// Renders the RN app in a browser via react-native-web so screen layouts can
// be checked and screenshotted without a simulator. Run with `npm run preview`.
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  define: { __DEV__: 'true', global: 'globalThis' },
  resolve: {
    extensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.js'],
    alias: [
      { find: /^react-native$/, replacement: 'react-native-web' },
      {
        find: /^.*\/native\/NativeWidgetBridge$/,
        replacement: resolve(__dirname, 'WidgetBridge.mock.ts'),
      },
    ],
  },
  optimizeDeps: {
    esbuildOptions: {
      resolveExtensions: [
        '.web.tsx',
        '.web.ts',
        '.web.js',
        '.tsx',
        '.ts',
        '.js',
      ],
      loader: { '.js': 'jsx' },
    },
  },
  server: { port: 8091 },
});
