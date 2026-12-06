/**
 * Provider registry and model selection resolver for BunKai Ask.
 * Normative rules: MODEL_PROVIDER_SYSTEM.md §4 & §8.
 */

import { localEngineManager } from '../../services/localEngineManager.ts'
import { anthropicAdapter } from './anthropic.ts'
import { getProviderDefinition } from './catalog.ts'
import { openaiCompatibleAdapter } from './openaiCompatible.ts'
import { getKey, hasKey } from './secrets/keyStore.ts'
import type { AiSettingsV1, ModelRef, ProviderConfig } from './settings.ts'
import type {
  AdapterKind,
  ChatAdapter,
  ProviderDefinition,
  ResolvedModelSelection,
} from './types.ts'
import { webllmAdapter } from './webllm.ts'

export function getAdapter(kind: AdapterKind): ChatAdapter {
  switch (kind) {
    case 'openai-compatible':
      return openaiCompatibleAdapter
    case 'anthropic':
      return anthropicAdapter
    case 'webllm':
      return webllmAdapter
    case 'chrome-prompt':
      return webllmAdapter
  }
}

function isLocalEndpoint(provider: ProviderDefinition, cfg: ProviderConfig): boolean {
  if (provider.adapter === 'webllm' || provider.adapter === 'chrome-prompt') {
    return true
  }
  const baseUrl = cfg.baseUrl ?? provider.baseUrl ?? ''
  try {
    const u = new URL(baseUrl)
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1'
  } catch {
    return false
  }
}

export interface ResolveDeps {
  hasKeyFn?: (providerId: string) => Promise<boolean>
  getKeyFn?: (providerId: string) => Promise<string | null>
  webGpuAvailableFn?: () => Promise<boolean>
}

export async function resolveSelection(
  settings: AiSettingsV1,
  purpose: 'chat' | 'task',
  deps: ResolveDeps = {},
): Promise<ResolvedModelSelection | null> {
  const hasKeyFn = deps.hasKeyFn ?? hasKey
  const getKeyFn = deps.getKeyFn ?? ((id: string) => getKey(id))
  const webGpuAvailableFn =
    deps.webGpuAvailableFn ??
    (async () => (await localEngineManager.checkWebGPUSupport()).supported)

  const candidates: ModelRef[] = []

  if (settings.onDeviceOnly) {
    const webllmModel =
      settings.models.default?.providerId === 'webllm'
        ? settings.models.default.modelId
        : settings.providers.webllm?.modelId || 'Llama-3.2-1B-Instruct-q4f16_1-MLC'
    candidates.push({ providerId: 'webllm', modelId: webllmModel })
  } else {
    if (purpose === 'task' && settings.models.summary) {
      candidates.push(settings.models.summary)
    }
    if (settings.models.default) {
      candidates.push(settings.models.default)
    }
    if (settings.models.fallback) {
      candidates.push(settings.models.fallback)
    }
  }

  for (const cand of candidates) {
    const cfg: ProviderConfig = settings.providers[cand.providerId] ?? {
      providerId: cand.providerId,
      enabled: cand.providerId === 'webllm',
    }
    const def = getProviderDefinition(cand.providerId, cfg)
    if (!def) continue

    const isLocal = isLocalEndpoint(def, cfg)
    if (!isLocal && !cfg.consentGiven) {
      continue
    }

    if (def.adapter === 'webllm') {
      const gpuOk = await webGpuAvailableFn()
      if (!gpuOk) continue
    }

    const requiresKey =
      def.auth.includes('api-key') && !def.auth.includes('none')
    if (requiresKey) {
      const present = await hasKeyFn(def.id)
      if (!present) continue
    }

    const modelId =
      cand.modelId ||
      cfg.modelId ||
      def.suggestedModels[0]?.id
    if (!modelId) continue

    const suggested = def.suggestedModels.find((m) => m.id === modelId)
    const displayName = suggested?.label ?? modelId

    return {
      provider: def,
      config: cfg,
      modelId,
      displayName,
      badge: def.badge,
      adapter: getAdapter(def.adapter),
      credentials: () => getKeyFn(def.id),
      contextWindow: def.adapter === 'webllm' ? 4096 : 32000,
    }
  }

  return null
}
