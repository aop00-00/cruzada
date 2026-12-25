/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.png'],
      manifest: {
        name: 'Configurador Cruzada',
        short_name: 'Cruzada',
        description: 'Diseña tu guante Cruzada zona por zona.',
        lang: 'es-MX',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0e0f11',
        theme_color: '#0e0f11',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Todo el molde y el catálogo quedan guardados para usarse sin conexión.
        globPatterns: ['**/*.{js,css,html,png,json,webmanifest,svg,woff2,glb,webp}'],
        // Las capas 2D sólo se usan si el equipo no tiene WebGL: no ocupan espacio de los demás.
        globIgnores: ['**/referencia/**', '**/moldes/*/dorso/**', '**/moldes/*/palma/**'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        // Desde la primera visita: sin esto, lo guardado se usa hasta la segunda vez que se abre.
        clientsClaim: true,
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
