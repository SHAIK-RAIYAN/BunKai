import type { EmbeddingSpec } from './types.ts'

export const RAG_PIPELINE_VERSION = 1

export const EMBEDDING_PRESETS: Record<'standard' | 'multilingual', EmbeddingSpec> = {
  standard: {
    modelId: 'Snowflake/snowflake-arctic-embed-xs',
    dims: 384,
    pooling: 'cls',
    queryPrefix: 'Represent this sentence for searching relevant passages: ',
    docPrefix: '',
    dtype: 'q8',
  },
  multilingual: {
    modelId: 'Xenova/multilingual-e5-small',
    dims: 384,
    pooling: 'mean',
    queryPrefix: 'query: ',
    docPrefix: 'passage: ',
    dtype: 'q8',
  },
}

export const CHUNK_TARGET_TOKENS = 240
export const CHUNK_MAX_TOKENS = 320
export const CHUNK_MIN_TOKENS = 60
export const CHUNK_OVERLAP_SENTENCES = 1
export const PARENT_MAX_TOKENS = 900

export const EMBED_BATCH_SIZE = 16
export const EMBED_BATCH_SIZE_WEBGPU = 32
export const VECTOR_BATCH_RECORD_SIZE = 64

export const LEXICAL_TOP_N = 40
export const VECTOR_TOP_N = 40
export const RRF_K = 60
export const FINAL_TOP_K = 8
export const MIN_VECTOR_SIM_FLOOR = 0.25
export const SUPPORT_OVERLAP_THRESHOLD = 0.35

export const MAX_LOADED_DOCS = 12
export const MAX_LOADED_VECTORS = 120000

export const SCANNED_PAGE_MIN_CHARS = 25
export const TIME_SLICE_MS = 8
export const TOKEN_SAFETY_MARGIN = 1.15

export const ORT_WASM_PATHS = '/ort/'
