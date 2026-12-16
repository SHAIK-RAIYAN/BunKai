/**
 * Web Worker entry point for BunKai RAG Engine, exposed via Comlink.
 */

import * as Comlink from 'comlink'
import { RagEngineImpl } from './ragEngine.ts'

const engine = new RagEngineImpl()

Comlink.expose(engine)
