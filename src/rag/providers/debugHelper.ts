/**
 * Dev-only (?ragdebug=1) provider test hook for Phase 4 verification.
 */

import { getProviderDefinition } from './catalog.ts'
import { getAdapter } from './registry.ts'
import type { TestResult } from './types.ts'

declare global {
  interface Window {
    __bunkaiRag?: Record<string, unknown>
  }
}

export function registerProviderDebugHook(): void {
  if (!import.meta.env.DEV || typeof window === 'undefined') return
  const existing = window.__bunkaiRag ?? {}
  window.__bunkaiRag = {
    ...existing,
    testProvider: async (providerId: string, apiKey: string | null = null): Promise<TestResult> => {
      const def = getProviderDefinition(providerId)
      if (!def) {
        return { ok: false, message: `Unknown provider: ${providerId}` }
      }
      const adapter = getAdapter(def.adapter)
      return adapter.testConnection(
        { providerId, enabled: true },
        apiKey,
        new AbortController().signal,
      )
    },
  }
}
