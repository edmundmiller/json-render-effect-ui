import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  build: { outDir: 'dist/demo' },
  publicDir: command === 'build' ? 'dist/pages' : 'dist/site',
  plugins: [{
    name: 'docs-index',
    configureServer(server) {
      // Vite only resolves directory indexes for source files, not public assets.
      server.middlewares.use((req, _res, next) => {
        req.url = req.url?.replace(/^\/docs\/(?=\?|$)/, '/docs/index.html')
        next()
      })
    },
  }],
}))
