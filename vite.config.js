import { readdirSync } from 'fs'
import { resolve } from 'path'
import { defineConfig } from 'vite'

// Every hand-written entry in blog/ becomes its own page. Files that start
// with an underscore are drafts or templates and are excluded on purpose.
const blogEntries = Object.fromEntries(
  readdirSync(resolve(__dirname, 'blog'))
    .filter((file) => file.endsWith('.html') && !file.startsWith('_'))
    .map((file) => [
      `blog-${file.slice(0, -5)}`,
      resolve(__dirname, 'blog', file),
    ])
)

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        blog: resolve(__dirname, 'blog.html'),
        privacy: resolve(__dirname, 'privacy.html'),
        ...blogEntries,
      },
    },
  },
})
