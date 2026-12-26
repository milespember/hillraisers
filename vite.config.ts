import { defineConfig, type Plugin } from 'vite'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Production workers read road paint, rails and garden arrays from each tile.
// The separate city-wide files are only loaded by the development server.
function packCity(): Plugin {
  let out: string
  let tool: string
  return {
    name: 'hill-raisers-city-tiles',
    apply: 'build',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir)
      tool = pathToFileURL(resolve(config.root, 'tools/squeeze.mjs')).href
      if (out === config.publicDir || out === config.root) throw new Error('Use a separate build directory')
    },
    closeBundle: {
      order: 'post', sequential: true,
      async handler(error?: Error) {
        if (error) return
        for (const file of ['ground/marks.bin', 'yards/yards.bin', 'world/tiles']) {
          if (!existsSync(resolve(out, file))) throw new Error('Missing SF city data: ' + file)
        }
        const { squeeze } = await import(tool)
        await squeeze(out)
      }
    }
  }
}

export default defineConfig({
  base: './',
  plugins: [packCity()],
  build: { target: 'es2023', chunkSizeWarningLimit: 4200 },
  worker: { format: 'es', rolldownOptions: { output: { codeSplitting: false } } },
  optimizeDeps: { noDiscovery: true, include: ['three', 'three/webgpu', 'three/tsl', 'earcut'] }
})
