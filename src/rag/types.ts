/**
 * Shared types for BunKai "Ask" (Browser-Only RAG).
 * Normative definitions from SYSTEM_ARCHITECTURE.md, DOCUMENT_INGESTION.md,
 * RETRIEVAL_AND_GENERATION.md, MODEL_PROVIDER_SYSTEM.md, and SECURITY_AND_PRIVACY.md.
 */

export type RagStatus =
  | 'none'
  | 'extracting'
  | 'chunked'
  | 'embedding'
  | 'ready'
  | 'paused'
  | 'failed'
  | 'outdated'

export type BlockKind =
  | 'heading'
  | 'paragraph'
  | 'list-item'
  | 'quote'
  | 'code'
  | 'table'
  | 'caption'
  | 'footnote'
  | 'math'
  | 'other'

export interface EmbeddingSpec {
  modelId: string
  dims: number
  pooling: 'cls' | 'mean'
  queryPrefix: string
  docPrefix: string
  dtype: 'q8' | 'fp16' | 'fp32'
}

export interface RagUnit {
  index: number
  href?: string
  label: string
  firstChunkOrdinal: number
  lastChunkOrdinal: number
}

export interface RagUnitInput {
  index: number
  href?: string
  label: string
}

export interface Locator {
  kind: 'epub' | 'pdf'
  cfi?: string
  href?: string
  spineIndex?: number
  page?: number
  pageEnd?: number
  yTop?: number
  positionRatio: number
}

export interface Block {
  kind: BlockKind
  text: string
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6
  locator: Omit<Locator, 'positionRatio'>
  source: 'text' | 'ocr'
}

export interface RagDocRecord {
  documentId: string
  format: 'epub' | 'pdf'
  title: string
  author: string
  lang?: string
  status: RagStatus
  pipelineVersion: number
  embedding: EmbeddingSpec
  units: RagUnit[]
  chunkCount: number
  parentCount: number
  totalChars: number
  embeddedCount: number
  scannedPages: number[]
  ocrPages: number[]
  skippedUnits: number[]
  byteSize: number
  error?: { code: string; message: string; at: number }
  createdAt: number
  updatedAt: number
}

export interface RagChunkRecord {
  id: string
  documentId: string
  ordinal: number
  parentOrdinal: number
  text: string
  breadcrumb: string[]
  kinds: BlockKind[]
  locator: Locator
  charStart: number
  charEnd: number
  tokenEstimate: number
  source: 'text' | 'ocr'
}

export interface RagParentRecord {
  id: string
  documentId: string
  ordinal: number
  firstChunkOrdinal: number
  lastChunkOrdinal: number
  breadcrumb: string[]
  tokenEstimate: number
}

export interface RagVectorBatch {
  documentId: string
  batchIndex: number
  firstOrdinal: number
  count: number
  dims: number
  vectors: ArrayBuffer
}

export type AnswerStyle = 'concise' | 'detailed' | 'simple' | 'exam'
export type ModelBadge = 'on-device' | 'free-tier' | 'your-key' | 'custom'

export interface Citation {
  n: number
  documentId: string
  bookTitle: string
  label: string
  href: string
  snippet: string
  chunkOrdinal: number
  source: 'text' | 'ocr'
  support?: 'strong' | 'weak'
}

export interface RagSummaryRecord {
  id: string
  documentId: string
  kind: 'chapter-summary' | 'recap' | 'study-set'
  scopeKey: string
  modelKey: string
  style: AnswerStyle
  content: string
  citations: Citation[]
  createdAt: number
}

export type AskScope =
  | { kind: 'book'; documentId: string }
  | { kind: 'chapter'; documentId: string; unitIndex: number; label: string }
  | { kind: 'upto'; documentId: string; maxUnitIndex: number; label: string }
  | { kind: 'library'; documentIds: string[] }

export interface ChatThreadRecord {
  id: string
  documentKey: string
  title: string
  createdAt: number
  updatedAt: number
  messageCount: number
}

export interface ChatMessageRecord {
  id: string
  threadId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  status?: 'complete' | 'stopped' | 'error' | 'not-found'
  citations?: Citation[]
  sourcesUsed?: { documentId: string; ordinals: number[] }[]
  model?: { providerId: string; modelId: string; displayName: string; badge: ModelBadge }
  scope?: AskScope
  style?: AnswerStyle
  task?: 'qa' | 'summary' | 'recap' | 'study' | 'compare' | 'search'
  error?: { code: string; message: string }
  focusContext?: { text: string; locatorHref?: string }
}

export interface StoredSecret {
  providerId: string
  scheme: 'device-wrap-v1' | 'passphrase-v1'
  iv: ArrayBuffer
  salt?: ArrayBuffer
  iterations?: number
  ciphertext: ArrayBuffer
  last4: string
  createdAt: number
  updatedAt: number
}

export interface SearchRequest {
  query: string
  documentIds: string[]
  filters?: {
    unitRange?: { documentId: string; maxUnitIndex: number }[]
    unitIndex?: { documentId: string; unitIndex: number }[]
    pageRange?: { documentId: string; from: number; to: number }[]
  }
  k?: number
  focusText?: string
}

export interface RetrievedPassage {
  documentId: string
  ordinal: number
  score: number
  vectorScore?: number
  lexicalRank?: number
  vectorRank?: number
  chunk: RagChunkRecord
}

export interface RetrievedContextItem {
  documentId: string
  parentOrdinal: number
  passages: RagChunkRecord[]
  hitOrdinals: number[]
  score: number
  tokenEstimate: number
}

export interface SearchResult {
  items: RetrievedContextItem[]
  relevance: 'good' | 'weak' | 'none'
  diagnostics: { lexicalMs: number; vectorMs: number; totalMs: number; candidates: number }
}

export interface BeginDocumentInput {
  documentId: string
  format: 'epub' | 'pdf'
  title: string
  author: string
  lang?: string
  embedding: EmbeddingSpec
  scannedPages?: number[]
  skippedUnits?: number[]
}

export type EngineEvent =
  | { type: 'model-download'; modelId: string; loadedBytes: number; totalBytes?: number }
  | { type: 'progress'; documentId: string; stage: 'extracting' | 'chunking' | 'embedding' | 'saving'; done: number; total: number }
  | { type: 'status'; documentId: string; status: RagStatus }
  | { type: 'error'; documentId?: string; code: string; message: string }
  | { type: 'backend'; device: 'webgpu' | 'wasm'; dtype: string }

export interface EngineInfo {
  device: 'webgpu' | 'wasm'
  dtype: string
  embedding: EmbeddingSpec
}

export interface RagEngine {
  init(
    opts: { wasmPaths: string; preferWebGPU: boolean; onEvent?: (e: EngineEvent) => void },
    onEvent?: (e: EngineEvent) => void,
  ): Promise<EngineInfo>
  beginDocument(meta: BeginDocumentInput): Promise<void>
  appendBlocks(documentId: string, unit: RagUnitInput, blocks: Block[]): Promise<{ chunksSoFar: number }>
  finishChunking(documentId: string): Promise<{ chunkCount: number }>
  embedPending(documentId: string): Promise<void>
  pause(documentId: string): Promise<void>
  cancel(documentId: string): Promise<void>
  deleteIndex(documentId: string): Promise<void>
  loadIndex(documentIds: string[]): Promise<void>
  search(req: SearchRequest): Promise<SearchResult>
  embedQuery(text: string): Promise<Float32Array>
  getPassages(documentId: string, fromOrdinal: number, toOrdinal: number): Promise<RagChunkRecord[]>
  getStatus(documentId: string): Promise<RagDocRecord | null>
  setEmbeddingSpec(spec: EmbeddingSpec): Promise<void>
  clearModelCache(): Promise<void>
  dispose(): Promise<void>
}

export interface RagEngineErrorShape {
  code: string
  message: string
  cause?: unknown
  retryable: boolean
}

export class EngineError extends Error implements RagEngineErrorShape {
  code: string
  retryable: boolean
  override cause?: unknown

  constructor(code: string, message: string, retryable = false, cause?: unknown) {
    super(message)
    this.name = 'EngineError'
    this.code = code
    this.retryable = retryable
    this.cause = cause
  }
}
