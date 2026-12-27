import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.ico',
        'favicon-16x16.png',
        'favicon-32x32.png',
        'favicon-48x48.png',
        'apple-touch-icon.png',
        'mask-icon.svg',
        'pwa-192x192.png',
        'pwa-512x512.png',
      ],
      manifest: {
        name: 'BunKai',
        short_name: 'BunKai',
        description: 'A production-grade, high-performance EPUB & PDF reading platform.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'browser',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg}'],
        globIgnores: [
          '**/webLlmWorker*.js',
          '**/webllm*.js',
          '**/ort/**',
          '**/rag-transformers*.js',
          '**/rag-ocr*.js',
        ],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/ort\/.*\.(?:wasm|mjs)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'bunkai-ort',
              expiration: {
                maxEntries: 4,
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@mlc-ai/web-llm')) {
            return 'webllm-engine'
          }
          if (id.includes('@huggingface/transformers') || id.includes('onnxruntime-web')) {
            return 'rag-transformers'
          }
          if (id.includes('tesseract.js')) {
            return 'rag-ocr'
          }
          if (id.includes('minisearch') || id.includes('comlink')) {
            return 'rag-vendor'
          }
          if (id.includes('pdfjs-dist')) {
            return 'pdf-engine'
          }
          if (id.includes('epubjs')) {
            return 'epub-engine'
          }
          if (id.includes('motion') || id.includes('@tanstack/react-virtual')) {
            return 'reader-vendor'
          }
        },
      },
    },
  },
})
