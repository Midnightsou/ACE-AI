import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '')
  const speechServiceUrl = env.LITEPARSE_URL || 'https://ace-ocr-server.onrender.com'
  const cleanSecret = (env.LITEPARSE_SECRET || '').trim().replace(/^["']|["']$/g, '')
  const proxyHeaders = cleanSecret ? { 'x-secret': cleanSecret } : {}
  const naijaAsrKey = (env.NAIJA_ASR_KEY || env.VITE_NAIJA_ASR_KEY || '').trim().replace(/^["']|["']$/g, '')
  const deepseekKey = env.DEEPSEEK_API_KEY || env.VITE_DEEPSEEK_API_KEY
  const serperKey = env.SERPER_API_KEY || env.VITE_SERPER_API_KEY
  const hfKey = env.HF_API_KEY || env.VITE_HF_API_KEY
  const deepseekHeaders = {
    Authorization: `Bearer ${deepseekKey || ''}`,
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/api/chat': {
          target: 'https://api.deepseek.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/chat$/, '/v1/chat/completions'),
          headers: deepseekHeaders.Authorization === 'Bearer '
            ? {}
            : deepseekHeaders,
        },
        '/api/search': {
          target: 'https://google.serper.dev',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/search$/, '/search'),
          headers: serperKey
            ? { 'X-API-KEY': serperKey }
            : {},
        },
        '/api/image': {
          target: 'https://router.huggingface.co',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/image$/, '/hf-inference/models/black-forest-labs/FLUX.1-schnell/v1/images/generations'),
          headers: hfKey
            ? { Authorization: `Bearer ${hfKey}`, 'Content-Type': 'application/json' }
            : {},
        },
        '/api/tts': naijaAsrKey
          ? {
              target: 'https://asr.naijallm.com',
              changeOrigin: true,
              rewrite: () => '/v1/audio/speech',
              headers: {
                Authorization: `Bearer ${naijaAsrKey}`,
              },
            }
          : {
              target: speechServiceUrl,
              changeOrigin: true,
              rewrite: (path) => path.replace(/^\/api\/tts/, '/tts'),
              headers: proxyHeaders,
            },
        '/api/ocr': {
          target: speechServiceUrl,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/ocr/, '/parse'),
          headers: proxyHeaders,
        },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            if (!id.includes('node_modules')) return

            // These load dynamically — exclude from chunks
            if (id.includes('plotly') || id.includes('react-plotly')) return undefined
            if (id.includes('pdfjs-dist')) return undefined
            if (id.includes('html2pdf')) return undefined
            if (id.includes('mammoth')) return undefined
            if (id.includes('lz-string')) return undefined
            if (id.includes('tesseract')) return undefined

            // Critical path — load first
            if (id.includes('react/') || id.includes('react-dom/')) return 'react-core'
            if (id.includes('react-router')) return 'react-router'

            // Firebase — split into smaller chunks
            if (id.includes('firebase/auth')) return 'firebase-auth'
            if (id.includes('firebase/firestore')) return 'firebase-firestore'
            if (id.includes('firebase/app')) return 'firebase-app'

            // State
            if (id.includes('zustand')) return 'zustand'

            // Math rendering — only loads when Math Mode opens
            if (id.includes('katex') || id.includes('react-katex')) return 'katex'

            // Code highlighting — only loads when Codex opens
            if (id.includes('syntax-highlighter') || id.includes('highlight.js')) return 'syntax'
          },
        },
      },
      minify: 'esbuild',
      target: 'esnext',
      chunkSizeWarningLimit: 1000,
      cssCodeSplit: true,
      assetsInlineLimit: 4096,
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-router-dom',
        'zustand',
      ],
      exclude: [
        'pdfjs-dist',
        'html2pdf.js',
        'mammoth',
        'plotly.js-dist-min',
      ],
    },
  }
})
