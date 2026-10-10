/// <reference types="node" />
// Renders the RN app in a browser via react-native-web so screen layouts can
// be checked and screenshotted without a simulator. Run with `npm run preview`.
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { defineConfig } from 'vite';
import { KEYS } from '../../src/config/keys.local';
import { proxy } from '../proxy';

const keys = {
  seoulBus: process.env.SEOUL_BUS_KEY ?? KEYS.seoulBus,
  seoulBike: process.env.SEOUL_BIKE_KEY ?? KEYS.seoulBike,
};

export default defineConfig({
  root: __dirname,
  // Served at /app/ by web/server.ts next to the API check page.
  base: '/app/',
  build: { outDir: 'dist', emptyOutDir: true },
  plugins: [
    react(),
    {
      name: 'api-proxy',
      configureServer(server) {
        server.middlewares.use('/app/proxy', (req, res) => {
          req.url = `/proxy${req.url}`;
          proxy(req, res, keys);
        });
      },
    },
  ],
  define: { __DEV__: 'true', global: 'globalThis' },
  resolve: {
    extensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.js'],
    alias: [
      { find: /^react-native$/, replacement: 'react-native-web' },
      {
        find: /^@react-native\/assets-registry\/registry$/,
        replacement: resolve(__dirname, 'assets-registry.web.ts'),
      },
      {
        find: /^.*\/native\/NativeWidgetBridge$/,
        replacement: resolve(__dirname, 'WidgetBridge.mock.ts'),
      },
      {
        find: /^.*\/native\/NativeAlightAlert$/,
        replacement: resolve(__dirname, 'AlightAlert.mock.ts'),
      },
      // Real APIs through the server, keys never in the browser.
      {
        find: /^(\.\.\/)+config$/,
        replacement: resolve(__dirname, 'config.web.ts'),
      },
      {
        find: /^\.\/http$/,
        replacement: resolve(__dirname, 'http.web.ts'),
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
