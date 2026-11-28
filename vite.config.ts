import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// BASE is set by the GitHub Pages deploy (e.g. "/bible-memorizer/"); "/" for local dev.
const base = process.env.BASE ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Memorizer',
        short_name: 'Memorizer',
        description: 'Memorize Scripture with games and spaced repetition.',
        theme_color: '#58cc02',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        // The emoji lists are big and rarely needed: fetched on first use, then cached.
        globIgnores: ['**/assets/compact-*.js'],
        // Bible files are big: cache them on first use instead of precaching all.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/assets\/(compact|messages)-[^/]*\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'emojis', expiration: { maxEntries: 8 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/bibles/'),
            handler: 'CacheFirst',
            options: { cacheName: 'bibles', expiration: { maxEntries: 20 } },
          },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
})
