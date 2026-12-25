/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Los productos, en el orden de `moldes/index.json`. */
const publico = new URL('./public/', import.meta.url), { moldes } = JSON.parse(readFileSync(new URL('moldes/index.json', publico), 'utf8')) as { moldes: { id: string; ruta: string }[] };
/**
 * Al abrir la app se guarda el 3D del primero. El de los demás se baja al abrirlos, o con calma cuando el primero ya está (pwa/sinConexion.ts),
 * y se queda guardado aparte. Al construir, su carpeta lleva la huella de sus archivos (3d → 3d-1a2b3c4d): una app abierta desde antes de publicar
 * otro modelo recibe el suyo completo o nada, nunca una mezcla.
 */
const aparte = moldes.slice(1).filter((m) => existsSync(new URL(`${m.ruta}/3d`, publico)));
const huella = (ruta: string) => {
  const h = createHash('sha256'), carpeta = new URL(`${ruta}/3d/`, publico);
  for (const f of readdirSync(carpeta).sort()) h.update(f).update(readFileSync(new URL(f, carpeta)));
  return h.digest('hex').slice(0, 8);
};
const versiones = Object.fromEntries(aparte.map((m) => [m.id, huella(m.ruta)]));
const JSONS = ['moldes/index.json', ...moldes.map((m) => `${m.ruta}/molde.json`).filter((f) => existsSync(new URL(f, publico)))];

export default defineConfig(({ command }) => ({
  define: { __VERSIONES__: JSON.stringify(command === 'build' ? versiones : {}) },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'logotipo-inicial',
      transformIndexHtml: (html) => html.replace('<!--logotipo-->', () => readFileSync(new URL('./src/marca/cruzada-boxing.svg', import.meta.url), 'utf8')),
    },
    {
      // Qué productos hay y cómo son se pide junto con el código, no después.
      name: 'moldes-iniciales',
      transformIndexHtml: () => JSONS.map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: 'anonymous', href: `/${f}` }, injectTo: 'head' as const })),
    },
    {
      // Antes de VitePWA, que al cerrar hace la lista de lo que se guarda.
      name: 'version-en-la-carpeta',
      apply: 'build',
      writeBundle: ({ dir }) => { for (const m of aparte) renameSync(join(dir!, m.ruta, '3d'), join(dir!, m.ruta, `3d-${versiones[m.id]}`)); },
    },
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.png'],
      manifest: {
        name: 'Configurador Cruzada Boxing',
        short_name: 'Cruzada',
        description: 'Diseña tus guantes, tu careta y tu protector Cruzada parte por parte.',
        lang: 'es-MX',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#000002',
        theme_color: '#000002',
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
        globIgnores: ['**/referencia/**', '**/moldes/*/dorso/**', '**/moldes/*/palma/**', ...aparte.map((m) => `**/${m.ruta}/3d-*/**`)],
        runtimeCaching: [{
          urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/moldes\/[^/]+\/3d-[0-9a-f]+\//.test(url.pathname),
          handler: 'CacheFirst',
          options: { cacheName: 'productos-3d', matchOptions: { ignoreVary: true } },
        }],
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
}));
