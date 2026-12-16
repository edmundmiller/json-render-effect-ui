import { build } from 'esbuild'
// Pin gzip alongside the minifier: Node's bundled zlib varies across releases.
import { gzip } from 'pako'
import pkg from '../package.json' with { type: 'json' }

const budgets = { '.': 2600, './catalog': 420 }

for (const [entry, budget] of Object.entries(budgets)) {
  const { outputFiles } = await build({
    entryPoints: [pkg.exports[entry].import],
    external: Object.keys(pkg.peerDependencies),
    bundle: true,
    format: 'esm',
    minify: true,
    write: false,
  })
  const bytes = gzip(outputFiles[0].contents).length
  console.log(`${entry}: ${bytes} B gzipped (budget ${budget} B, peers excluded)`)
  if (bytes > budget) {
    console.error(`${entry} exceeds its budget by ${bytes - budget} B`)
    process.exitCode = 1
  }
}
