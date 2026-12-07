import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

// ONNX Runtime Web's WebAssembly files, served from /ort/ (dev) and copied
// into the build: only downloaded when a coach uses automatic following.
const ORT_FILES = ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']
const ortFile = (f: string) => fileURLToPath(new URL(`./node_modules/onnxruntime-web/dist/${f}`, import.meta.url))
function onnxRuntimeFiles(): Plugin {
  return {
    name: 'onnx-runtime-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const f = req.url?.match(/^\/ort\/([\w.-]+)/)?.[1]
        if (!f || !ORT_FILES.includes(f)) return next()
        res.setHeader('Content-Type', f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
        res.end(readFileSync(ortFile(f)))
      })
    },
    generateBundle() {
      for (const f of ORT_FILES) this.emitFile({ type: 'asset', fileName: `ort/${f}`, source: readFileSync(ortFile(f)) })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), onnxRuntimeFiles()],
  resolve: {
    // The device renderer imports the composition from ../Renderer/src: use
    // this app's single copy of React and Remotion for it too.
    dedupe: ['react', 'react-dom', 'remotion', '@remotion/media', '@remotion/player'],
  },
  server: { fs: { allow: ['..'] } },
})
