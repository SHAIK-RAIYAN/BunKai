/**
 * Verifies that the eager app-shell `index-*.js` chunk stays within +15 kB gzip
 * of the pre-RAG baseline (150.38 kB gzip on e90723b -> max 165.38 kB gzip).
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_ASSETS = path.resolve(__dirname, '../dist/assets')

const BASELINE_GZIP_KB = 150.38
const MAX_GROWTH_KB = 15.0
const MAX_ALLOWED_KB = BASELINE_GZIP_KB + MAX_GROWTH_KB

async function main() {
  const files = await fs.readdir(DIST_ASSETS)
  const candidates = files.filter((f) => /^index-.*\.js$/.test(f))
  if (candidates.length === 0) {
    throw new Error('Could not find dist/assets/index-*.js. Run npm run build first.')
  }

  let indexJs = candidates[0]
  let raw = await fs.readFile(path.join(DIST_ASSETS, indexJs))
  for (const cand of candidates.slice(1)) {
    const buf = await fs.readFile(path.join(DIST_ASSETS, cand))
    if (buf.byteLength > raw.byteLength) {
      indexJs = cand
      raw = buf
    }
  }
  const gzipBytes = gzipSync(raw).byteLength
  const gzipKb = Number((gzipBytes / 1024).toFixed(2))
  const deltaKb = Number((gzipKb - BASELINE_GZIP_KB).toFixed(2))

  console.log(
    `[check:bundle] ${indexJs}: ${gzipKb} kB gzip (baseline ${BASELINE_GZIP_KB} kB, delta ${deltaKb >= 0 ? '+' : ''}${deltaKb} kB, budget <= ${MAX_ALLOWED_KB.toFixed(2)} kB)`,
  )

  if (gzipKb > MAX_ALLOWED_KB) {
    console.error(
      `[check:bundle] FAILED: index chunk (${gzipKb} kB) exceeds budget (${MAX_ALLOWED_KB.toFixed(2)} kB).`,
    )
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
