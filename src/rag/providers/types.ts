/**
 * Provider and adapter interfaces for BunKai Ask.
 * Normative definitions: MODEL_PROVIDER_SYSTEM.md §2.
 */

import type { ModelBadge } from '../types.ts'
import type { ProviderConfig } from './settings.ts'

export type AdapterKind = 'openai-compatible' | 'anthropic' | 'webllm' | 'chrome-prompt'
export type AuthKind = 'none' | 'api-key' | 'oauth-pkce'

export interface ProviderCapabilities {
  streaming: boolean
  listModels: boolean
  jsonMode: boolean
  sendTopP: boolean
  streamOptionsUsage: boolean
  extraHeaders?: Record<string, string>
}

export interface SuggestedModel {
  id: string
  label: string
  free?: boolean
  note?: string
}

export interface ProviderDefinition {
  id: string
  displayName: string
  adapter: AdapterKind
  baseUrl?: string
  auth: AuthKind[]
  badge: ModelBadge
  freeTier: 'yes' | 'trial' | 'no' | 'local'
  keyUrl?: string
  termsUrl?: string
  privacyNote: string
  suggestedModels: SuggestedModel[]
  capabilities: ProviderCapabilities
  limits?: {
    maxContextBudgetTokens?: number
    rpm?: number
  }
}

export interface ModelInfo {
  id: string
  label: string
  contextWindow?: number
  free?: boolean
}

export interface ChatMessageIn {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatRequest {
  model: string
  messages: ChatMessageIn[]
  maxTokens: number
  temperature: number
  topP?: number
  json?: boolean
}

export type ChatDelta =
  | { type: 'text'; text: string }
  | { type: 'done'; finishReason?: string; usage?: { input?: number; output?: number } }

export interface TestResult {
  ok: boolean
  message: string
  models?: ModelInfo[]
  status?: number
}

export interface ChatAdapter {
  id: AdapterKind
  streamChat(req: ChatRequest, signal: AbortSignal, ctx: AdapterCallContext): AsyncIterable<ChatDelta>
  complete(req: ChatRequest, signal: AbortSignal, ctx: AdapterCallContext): Promise<string>
  listModels?(cfg: ProviderConfig, apiKey: string | null, signal: AbortSignal): Promise<ModelInfo[]>
  testConnection(cfg: ProviderConfig, apiKey: string | null, signal: AbortSignal): Promise<TestResult>
}

export interface AdapterCallContext {
  provider: ProviderDefinition
  config: ProviderConfig
  apiKey: string | null
}

export interface ResolvedModelSelection {
  provider: ProviderDefinition
  config: ProviderConfig
  modelId: string
  displayName: string
  badge: ModelBadge
  adapter: ChatAdapter
  credentials: () => Promise<string | null>
  contextWindow: number
}
