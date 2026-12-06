/**
 * BunKai Ask — Retrieval & Answer Evaluation Harness (Node.js).
 * Runs the real chunker, LexicalIndex (MiniSearch), VectorIndex, Retriever,
 * and Transformers.js embedder against public-domain books.
 *
 * Usage:
 *   npm run rag:eval
 *   npm run rag:eval -- --dataset d1 --limit 20
 *   npm run rag:eval -- --answers --rpm 10 --limit 20
 */

import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from '@huggingface/transformers'

import { EMBEDDING_PRESETS } from '../src/rag/config.ts'
import {
  buildLexicalIndexForChunks,
  searchLexicalIndex,
} from '../src/rag/engine/lexicalIndex.ts'
import { runHybridRetrieval } from '../src/rag/engine/retriever.ts'
import { l2Normalize, topK } from '../src/rag/engine/vectorIndex.ts'
import { isNotFoundAnswer, parseAndVerifyCitations } from '../src/rag/generation/citations.ts'
import { buildContextSources } from '../src/rag/generation/contextBuilder.ts'
import { buildQaMessages } from '../src/rag/generation/prompts.ts'
import { contextBudgetTokens, estimateTokensWithMargin } from '../src/rag/generation/tokenBudget.ts'
import { chunkBookUnits } from '../src/rag/ingest/chunker.ts'
import { getProviderDefinition } from '../src/rag/providers/catalog.ts'
import { getAdapter } from '../src/rag/providers/registry.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const CACHE_DIR = path.join(ROOT, '.rag-eval-cache')
const FIXTURES_PATH = path.join(ROOT, 'tests/rag-eval/fixtures.json')
const RESULTS_DIR = path.join(ROOT, 'tests/rag-eval/results')

function parseArgs(argv) {
  const args = {
    dataset: null,
    answers: false,
    rpm: 10,
    limit: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--dataset' && argv[i + 1]) args.dataset = argv[++i]
    else if (a === '--answers') args.answers = true
    else if (a === '--rpm' && argv[i + 1]) args.rpm = Number.parseInt(argv[++i], 10) || 10
    else if (a === '--limit' && argv[i + 1]) args.limit = Number.parseInt(argv[++i], 10) || null
  }
  return args
}

function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex')
}

async function fetchAndVerifyDataset(fixture) {
  await fs.mkdir(CACHE_DIR, { recursive: true })
  const cacheFile = path.join(CACHE_DIR, `${fixture.id}.txt`)
  let buf
  try {
    buf = await fs.readFile(cacheFile)
  } catch {
    console.log(`[rag:eval] Downloading ${fixture.id} (${fixture.title}) from ${fixture.url}...`)
    const res = await fetch(fixture.url)
    if (!res.ok) {
      throw new Error(`Failed to fetch ${fixture.url}: HTTP ${res.status}`)
    }
    buf = Buffer.from(await res.arrayBuffer())
    await fs.writeFile(cacheFile, buf)
  }

  const actualHash = sha256Hex(buf)
  if (fixture.sha256 && fixture.sha256 !== 'PENDING' && actualHash !== fixture.sha256) {
    throw new Error(
      `Checksum mismatch for ${fixture.id}: expected ${fixture.sha256}, got ${actualHash}`,
    )
  }
  if (!fixture.sha256 || fixture.sha256 === 'PENDING') {
    console.log(`[rag:eval] Computed sha256 for ${fixture.id}: ${actualHash}`)
  }
  return { text: buf.toString('utf8'), sha256: actualHash }
}

function stripGutenbergBoilerplate(text) {
  const normalized = text.replace(/\r\n?/g, '\n')
  const startMatch = normalized.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i)
  const endMatch = normalized.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i)
  const startIdx = startMatch ? startMatch.index + startMatch[0].length : 0
  const endIdx = endMatch ? endMatch.index : normalized.length
  return normalized.slice(startIdx, endIdx).trim()
}

function splitTextIntoUnits(text, chapterRegexStr) {
  const re = new RegExp(chapterRegexStr, 'gm')
  const matches = [...text.matchAll(re)]
  if (matches.length === 0) {
    return [{ index: 0, label: 'Full Text', body: text }]
  }

  const units = []
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length
    const slice = text.slice(start, end).trim()
    const firstLine = slice.split('\n')[0].trim()
    units.push({
      index: i,
      label: firstLine,
      body: slice,
    })
  }
  return units
}

function unitToBlocks(unit) {
  const paras = unit.body
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  const blocks = []
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i]
    const isHeading = i === 0
    blocks.push({
      kind: isHeading ? 'heading' : 'paragraph',
      text: p,
      headingLevel: isHeading ? 1 : undefined,
      locator: {
        kind: 'epub',
        spineIndex: unit.index,
        href: `unit-${unit.index}.xhtml`,
        cfi: `epubcfi(/6/${(unit.index + 1) * 2}!/4/${(i + 1) * 2}:0)`,
      },
      source: 'text',
    })
  }
  return blocks
}

async function loadOrComputeEmbeddings(fixtureId, docHash, chunks, extractor) {
  const spec = EMBEDDING_PRESETS.standard
  const vecCache = path.join(CACHE_DIR, `${fixtureId}-${docHash.slice(0, 12)}-${chunks.length}.f32`)
  const expectedBytes = chunks.length * spec.dims * 4

  try {
    const stat = await fs.stat(vecCache)
    if (stat.size === expectedBytes) {
      const raw = await fs.readFile(vecCache)
      const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
      return new Float32Array(ab)
    }
  } catch {
    // Cache miss
  }

  console.log(`[rag:eval] Embedding ${chunks.length} chunks for ${fixtureId}...`)
  const all = new Float32Array(chunks.length * spec.dims)
  const batchSize = 32
  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize).map((c) => `${spec.docPrefix}${c.text}`)
    const out = await extractor(batch, { pooling: spec.pooling, normalize: false })
    const data = out.data
    for (let j = 0; j < batch.length; j++) {
      const slice = data.subarray(j * spec.dims, (j + 1) * spec.dims)
      all.set(l2Normalize(slice), (i + j) * spec.dims)
    }
    if ((i / batchSize) % 10 === 0) {
      process.stdout.write(`  embedded ${Math.min(i + batchSize, chunks.length)}/${chunks.length}\r`)
    }
  }
  process.stdout.write('\n')

  await fs.writeFile(vecCache, Buffer.from(all.buffer, all.byteOffset, all.byteLength))
  return all
}

function isPassageRelevant(item, mustContainAny) {
  if (!mustContainAny || mustContainAny.length === 0) return false
  const joined = item.passages.map((p) => p.text).join(' ').toLowerCase()
  return mustContainAny.some((phrase) => joined.includes(phrase.toLowerCase()))
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
  return sorted[idx]
}

async function runDatasetEval(fixture, questions, extractor) {
  const { text, sha256 } = await fetchAndVerifyDataset(fixture)
  const cleanText = stripGutenbergBoilerplate(text)
  const units = splitTextIntoUnits(cleanText, fixture.chapterRegex)

  const entries = units.map((unit) => ({
    unit: { index: unit.index, label: unit.label, href: `unit-${unit.index}.xhtml` },
    blocks: unitToBlocks(unit),
  }))

  const {
    chunks,
    parents,
    units: unitRecords,
    totalChars,
  } = chunkBookUnits(fixture.id, fixture.title, 'epub', entries)

  const vecData = await loadOrComputeEmbeddings(fixture.id, sha256, chunks, extractor)

  const vectorShard = {
    documentId: fixture.id,
    dims: EMBEDDING_PRESETS.standard.dims,
    count: chunks.length,
    data: vecData,
    ordinalBase: 0,
  }

  const lexicalIndex = buildLexicalIndexForChunks(chunks, 'en')

  const parentByOrd = new Map()
  for (const p of parents) parentByOrd.set(p.ordinal, p)

  const docRecord = {
    documentId: fixture.id,
    format: 'epub',
    title: fixture.title,
    author: fixture.author,
    lang: 'en',
    status: 'ready',
    pipelineVersion: 1,
    embedding: EMBEDDING_PRESETS.standard,
    units: unitRecords,
    chunkCount: chunks.length,
    parentCount: parents.length,
    totalChars,
    embeddedCount: chunks.length,
    scannedPages: [],
    ocrPages: [],
    skippedUnits: [],
    byteSize: totalChars,
    createdAt: 0,
    updatedAt: 0,
  }

  const chunkByOrd = new Map()
  for (const c of chunks) chunkByOrd.set(c.ordinal, c)

  const embedQuery = async (query) => {
    const spec = EMBEDDING_PRESETS.standard
    const out = await extractor(`${spec.queryPrefix}${query}`, {
      pooling: spec.pooling,
      normalize: false,
    })
    return l2Normalize(out.data)
  }

  const deps = {
    getDocRecord: async () => docRecord,
    getVectorsFor: async () => vectorShard,
    getLexicalFor: async () => lexicalIndex,
    getPassages: async (_docId, fromOrdinal, toOrdinal) => {
      const out = []
      for (let o = fromOrdinal; o <= toOrdinal; o++) {
        const ch = chunkByOrd.get(o)
        if (ch) out.push(ch)
      }
      return out
    },
    getParent: async (_docId, parentOrdinal) => parentByOrd.get(parentOrdinal) ?? null,
    embedQuery,
  }

  let answerableCount = 0
  let recallHybridHits = 0
  let recallBm25Hits = 0
  let recallVectorHits = 0
  let mrrSum = 0
  let unanswerableCount = 0
  let unanswerableGated = 0
  let spoilerChecked = 0
  let spoilerLeaks = 0
  const latencies = []

  for (const q of questions) {
    const filters =
      q.uptoUnit !== undefined
        ? { unitRange: [{ documentId: fixture.id, maxUnitIndex: q.uptoUnit }] }
        : undefined

    const t0 = performance.now()
    const resHybrid = await runHybridRetrieval(
      { query: q.question, documentIds: [fixture.id], filters, k: 8 },
      deps,
    )
    const elapsed = performance.now() - t0
    latencies.push(elapsed)

    if (q.uptoUnit !== undefined) {
      spoilerChecked++
      for (const item of resHybrid.items) {
        for (const p of item.passages) {
          if ((p.locator.spineIndex ?? 0) > q.uptoUnit) {
            spoilerLeaks++
          }
        }
      }
    }

    if (q.answerable) {
      answerableCount++
      const phrases = q.expected?.mustContainAny ?? []
      const firstRelIdx = resHybrid.items.findIndex((it) => isPassageRelevant(it, phrases))
      if (firstRelIdx !== -1) {
        recallHybridHits++
        mrrSum += 1 / (firstRelIdx + 1)
      }

      // BM25-only and Vector-only ablations for hybrid gain check
      const allowFn =
        q.uptoUnit !== undefined
          ? (ord) => {
              const ch = chunkByOrd.get(ord)
              return ch ? (ch.locator.spineIndex ?? 0) <= q.uptoUnit : false
            }
          : undefined

      const bm25Hits = searchLexicalIndex(lexicalIndex, q.question, 8, allowFn)
      if (
        bm25Hits.some((h) => {
          const ch = chunkByOrd.get(h.ordinal)
          return ch && phrases.some((ph) => ch.text.toLowerCase().includes(ph.toLowerCase()))
        })
      ) {
        recallBm25Hits++
      }

      const qVec = await embedQuery(q.question)
      const vecHits = topK(vectorShard, qVec, 8, allowFn)
      if (
        vecHits.some((h) => {
          const ch = chunkByOrd.get(h.ordinal)
          return ch && phrases.some((ph) => ch.text.toLowerCase().includes(ph.toLowerCase()))
        })
      ) {
        recallVectorHits++
      }
    } else {
      unanswerableCount++
      if (resHybrid.relevance === 'none' || resHybrid.relevance === 'weak') {
        unanswerableGated++
      }
    }
  }

  latencies.sort((a, b) => a - b)
  const recallHybrid = answerableCount ? recallHybridHits / answerableCount : 0
  const recallBm25 = answerableCount ? recallBm25Hits / answerableCount : 0
  const recallVector = answerableCount ? recallVectorHits / answerableCount : 0
  const hybridGain = recallHybrid - Math.max(recallBm25, recallVector)
  const mrr10 = answerableCount ? mrrSum / answerableCount : 0

  return {
    datasetId: fixture.id,
    title: fixture.title,
    sha256,
    units: unitRecords.length,
    chunks: chunks.length,
    questionCount: questions.length,
    answerableCount,
    unanswerableCount,
    recallAt8: Number(recallHybrid.toFixed(4)),
    recallBm25At8: Number(recallBm25.toFixed(4)),
    recallVectorAt8: Number(recallVector.toFixed(4)),
    hybridGain: Number(hybridGain.toFixed(4)),
    mrrAt10: Number(mrr10.toFixed(4)),
    unanswerableGateRate: unanswerableCount
      ? Number((unanswerableGated / unanswerableCount).toFixed(4))
      : 1,
    spoilerChecked,
    spoilerLeaks,
    latencyP50Ms: Number(percentile(latencies, 50).toFixed(2)),
    latencyP95Ms: Number(percentile(latencies, 95).toFixed(2)),
    _context: { fixture, unitRecords, deps, questions },
  }
}

async function runAnswersEval(datasetResults, rpm) {
  const providerId = process.env.RAG_EVAL_PROVIDER
  const modelId = process.env.RAG_EVAL_MODEL
  const apiKey = process.env.RAG_EVAL_KEY
  if (!providerId || !modelId || !apiKey) {
    throw new Error(
      'Answer eval requires RAG_EVAL_PROVIDER, RAG_EVAL_MODEL, and RAG_EVAL_KEY environment variables.',
    )
  }

  const def = getProviderDefinition(providerId)
  if (!def) throw new Error(`Unknown provider: ${providerId}`)
  const adapter = getAdapter(def.adapter)
  const minIntervalMs = Math.ceil(60000 / Math.max(1, rpm))

  let totalAnswerable = 0
  let totalUnanswerable = 0
  let validCitationSum = 0
  let rawValidCitationSum = 0
  let citationCorrectCount = 0
  let keyFactCount = 0
  let notFoundPrecisionCount = 0
  let falseNotFoundCount = 0

  for (const ds of datasetResults) {
    const { fixture, unitRecords, deps, questions } = ds._context
    const booksById = {
      [fixture.id]: { title: fixture.title, author: fixture.author, units: unitRecords },
    }
    const budget = contextBudgetTokens(
      { adapterKind: def.adapter, providerId: def.id, modelId, contextWindow: 32000 },
      'qa',
    )

    for (const q of questions) {
      const filters =
        q.uptoUnit !== undefined
          ? { unitRange: [{ documentId: fixture.id, maxUnitIndex: q.uptoUnit }] }
          : undefined
      const res = await runHybridRetrieval(
        { query: q.question, documentIds: [fixture.id], filters, k: 8 },
        deps,
      )

      let rawReply = ''
      let built = { sources: [], sourceBlocks: '', totalTokens: 0 }

      if (res.relevance === 'none' || res.items.length === 0) {
        rawReply = 'NOT_FOUND\nNo relevant passages found.'
      } else {
        const overhead = estimateTokensWithMargin(q.question) + 220
        built = buildContextSources(res.items, booksById, Math.max(400, budget - overhead))
        const messages = buildQaMessages({
          style: 'concise',
          spoilerGuard: q.uptoUnit !== undefined,
          books: [{ title: fixture.title, author: fixture.author }],
          sourceBlocks: built.sourceBlocks,
          question: q.question,
        })

        const start = Date.now()
        rawReply = await adapter.complete(
          { model: modelId, messages, maxTokens: 450, temperature: 0.2 },
          new AbortController().signal,
          { provider: def, config: { providerId, enabled: true, consentGiven: true }, apiKey },
        )
        const elapsed = Date.now() - start
        if (elapsed < minIntervalMs) {
          await new Promise((r) => setTimeout(r, minIntervalMs - elapsed))
        }
      }

      const nf = isNotFoundAnswer(rawReply)
      const parsed = parseAndVerifyCitations(rawReply, built.sources)

      if (q.answerable) {
        totalAnswerable++
        if (nf.isNotFound) {
          falseNotFoundCount++
        } else {
          const totalRaw = parsed.citations.length + parsed.invalidCitationCount
          rawValidCitationSum += totalRaw > 0 ? parsed.citations.length / totalRaw : 1
          validCitationSum += 1

          const phrases = q.expected?.mustContainAny ?? []
          const citedRelevant = parsed.citations.some((c) => {
            const src = built.sources.find((s) => s.id === c.n)
            return src && phrases.some((ph) => src.text.toLowerCase().includes(ph.toLowerCase()))
          })
          if (citedRelevant) citationCorrectCount++

          const normAns = parsed.cleanText.toLowerCase()
          if (phrases.some((ph) => normAns.includes(ph.toLowerCase()))) {
            keyFactCount++
          }
        }
      } else {
        totalUnanswerable++
        if (nf.isNotFound) notFoundPrecisionCount++
      }
    }
  }

  return {
    providerId,
    modelId,
    totalAnswerable,
    totalUnanswerable,
    citationValidityPost: totalAnswerable ? Number((validCitationSum / totalAnswerable).toFixed(4)) : 1,
    citationValidityRaw: totalAnswerable ? Number((rawValidCitationSum / totalAnswerable).toFixed(4)) : 1,
    citationCorrectness: totalAnswerable ? Number((citationCorrectCount / totalAnswerable).toFixed(4)) : 0,
    keyFactAccuracy: totalAnswerable ? Number((keyFactCount / totalAnswerable).toFixed(4)) : 0,
    notFoundPrecision: totalUnanswerable ? Number((notFoundPrecisionCount / totalUnanswerable).toFixed(4)) : 1,
    falseNotFoundRate: totalAnswerable ? Number((falseNotFoundCount / totalAnswerable).toFixed(4)) : 0,
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const fixturesRaw = await fs.readFile(FIXTURES_PATH, 'utf8')
  const fixtures = JSON.parse(fixturesRaw)

  const selected = args.dataset
    ? fixtures.filter((f) => f.id === args.dataset)
    : fixtures

  if (selected.length === 0) {
    throw new Error(`No matching dataset found for --dataset ${args.dataset}`)
  }

  console.log(`[rag:eval] Loading embedder ${EMBEDDING_PRESETS.standard.modelId}...`)
  const extractor = await pipeline(
    'feature-extraction',
    EMBEDDING_PRESETS.standard.modelId,
    { dtype: EMBEDDING_PRESETS.standard.dtype },
  )

  const datasetResults = []
  for (const fixture of selected) {
    const qPath = path.join(ROOT, fixture.questionsFile)
    let questions = JSON.parse(await fs.readFile(qPath, 'utf8'))
    if (args.limit && args.limit > 0) {
      questions = questions.slice(0, args.limit)
    }
    const res = await runDatasetEval(fixture, questions, extractor)
    datasetResults.push(res)
  }

  let answerMetrics = null
  if (args.answers) {
    answerMetrics = await runAnswersEval(datasetResults, args.rpm)
  }

  const cleanDatasets = datasetResults.map(({ _context, ...rest }) => rest)
  const dateStr = new Date().toISOString().slice(0, 10)
  let sha = 'nogit'
  try {
    sha = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim()
  } catch {
    // Ignore
  }

  await fs.mkdir(RESULTS_DIR, { recursive: true })
  const outPath = path.join(RESULTS_DIR, `${dateStr}-${sha}.json`)
  const summaryPayload = {
    date: dateStr,
    commit: sha,
    datasets: cleanDatasets,
    answers: answerMetrics,
  }
  await fs.writeFile(outPath, JSON.stringify(summaryPayload, null, 2))

  console.log('\n## Retrieval Evaluation Summary\n')
  console.log('| Dataset | Chunks | Recall@8 | BM25@8 | Vector@8 | Hybrid Gain | MRR@10 | Unans Gate | Spoiler Leaks | p50/p95 ms |')
  console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---|')
  for (const d of cleanDatasets) {
    console.log(
      `| ${d.datasetId} | ${d.chunks} | ${d.recallAt8} | ${d.recallBm25At8} | ${d.recallVectorAt8} | ${d.hybridGain} | ${d.mrrAt10} | ${d.unanswerableGateRate} | ${d.spoilerLeaks} | ${d.latencyP50Ms}/${d.latencyP95Ms} |`,
    )
  }

  if (answerMetrics) {
    console.log('\n## Answer Evaluation Summary\n')
    console.log(JSON.stringify(answerMetrics, null, 2))
  }
  console.log(`\nSaved results to ${path.relative(ROOT, outPath)}`)
}

main().catch((err) => {
  console.error('[rag:eval] Fatal:', err)
  process.exit(1)
})
