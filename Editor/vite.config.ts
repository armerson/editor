import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // The device renderer imports the composition from ../Renderer/src: use
    // this app's single copy of React and Remotion for it too.
    dedupe: ['react', 'react-dom', 'remotion', '@remotion/media', '@remotion/player'],
  },
  server: { fs: { allow: ['..'] } },
})
