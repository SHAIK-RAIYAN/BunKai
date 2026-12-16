import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const TRANSFORMERS_PKG = path.join(ROOT, 'node_modules', '@huggingface', 'transformers', 'package.json')
const ORT_PKG = path.join(ROOT, 'node_modules', 'onnxruntime-web', 'package.json')
const ORT_DIST = path.join(ROOT, 'node_modules', 'onnxruntime-web', 'dist')
const OUT_DIR = path.join(ROOT, 'public', 'ort')

const ASSETS = [
  'ort-wasm-simd-threaded.asyncify.mjs',
  'ort-wasm-simd-threaded.asyncify.wasm',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
]

if (!fs.existsSync(TRANSFORMERS_PKG) || !fs.existsSync(ORT_PKG)) {
  console.error('Missing @huggingface/transformers or onnxruntime-web in node_modules.')
  process.exit(1)
}

const transformersJson = JSON.parse(fs.readFileSync(TRANSFORMERS_PKG, 'utf8'))
const ortJson = JSON.parse(fs.readFileSync(ORT_PKG, 'utf8'))

const expectedOrtVersion = transformersJson.dependencies?.['onnxruntime-web']
const installedOrtVersion = ortJson.version

if (!expectedOrtVersion || expectedOrtVersion !== installedOrtVersion) {
  console.error(
    `onnxruntime-web version mismatch: @huggingface/transformers expects "${expectedOrtVersion}", installed is "${installedOrtVersion}".`,
  )
  process.exit(1)
}

fs.mkdirSync(OUT_DIR, { recursive: true })

console.log(`Copying onnxruntime-web@${installedOrtVersion} WASM assets to public/ort/...`)
for (const file of ASSETS) {
  const src = path.join(ORT_DIST, file)
  const dest = path.join(OUT_DIR, file)
  if (!fs.existsSync(src)) {
    console.error(`Missing ORT asset: ${src}`)
    process.exit(1)
  }
  fs.copyFileSync(src, dest)
  const sizeMB = (fs.statSync(dest).size / (1024 * 1024)).toFixed(2)
  console.log(`  ✓ ${file} (${sizeMB} MiB)`)
}
