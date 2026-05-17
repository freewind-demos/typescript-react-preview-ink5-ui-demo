import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createInkPreviewApi } from './server/ink-preview-api'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'ink-preview-api',
      configureServer(server) {
        const api = createInkPreviewApi(server)

        server.middlewares.use(api.middleware)

        return () => {
          server.watcher.on('change', (file) => {
            if (!file.includes('/server/ink/')) return

            api.bumpVersion()
            server.ws.send({
              type: 'custom',
              event: 'ink-preview:update',
            })
          })
        }
      },
    },
  ],
})
