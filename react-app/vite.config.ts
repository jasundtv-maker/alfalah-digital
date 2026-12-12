import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'alfalah-offline-shell',
      apply: 'build',
      generateBundle: {
        order: 'post',
        handler(_options, bundle) {
          const read = (path: string) => readFileSync(new URL(path, import.meta.url))
          const worker = read('./service-worker.js').toString()
          const hash = createHash('sha256')
          const manifest = read('./public/manifest.webmanifest')
          const icons = JSON.parse(manifest.toString()).icons as { src: string }[]
          const publicFiles = ['/manifest.webmanifest', '/alfalah-logo-64.png', ...icons.map((icon) => icon.src)]
          hash.update(read('./index.html'))
          for (const path of publicFiles) hash.update(read('./public' + path))
          const assets = Object.keys(bundle).filter((name) => name.startsWith('assets/')).sort()
          for (const name of assets) {
            const entry = bundle[name]
            hash.update(name).update(entry.type === 'asset' ? entry.source : entry.code)
          }
          const version = hash.update(worker).digest('hex').slice(0, 20)
          this.emitFile({
            type: 'asset',
            fileName: 'sw.js',
            source: worker.replace('__BUILD_VERSION__', version)
              .replace('__BUILD_ASSETS__', JSON.stringify([...publicFiles, ...assets.map((name) => '/' + name)])),
          })
        },
      },
    },
  ],
})
