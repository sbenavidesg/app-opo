import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Rutas relativas: sirve igual en GitHub Pages que en cualquier otro alojamiento estático.
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'], maximumFileSizeToCacheInBytes: 6_000_000 },
      manifest: {
        name: 'Preparación GACE', short_name: 'GACE', lang: 'es-ES', display: 'standalone',
        description: 'Temario, test y simulacros para el Cuerpo de Gestión de la Administración Civil del Estado',
        background_color: '#f4f6f7', theme_color: '#1d4e5f',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
})
