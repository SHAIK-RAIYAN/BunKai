/**
 * BunKai Local AI Web Worker
 * Runs @mlc-ai/web-llm inference in a dedicated background worker
 * to ensure zero UI freezes or interruptions for the reader.
 */

import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm'

const handler = new WebWorkerMLCEngineHandler()

self.onmessage = (msg: MessageEvent) => {
  handler.onmessage(msg)
}

