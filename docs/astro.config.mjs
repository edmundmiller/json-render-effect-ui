import { defineConfig } from 'astro/config'
import expressiveCode from 'astro-expressive-code'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  publicDir: '../public',
  outDir: '../dist/site',
  integrations: [expressiveCode()],
  vite: { plugins: [tailwindcss()] },
})
