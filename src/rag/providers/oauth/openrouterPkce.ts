/**
 * OpenRouter OAuth 2.0 PKCE (S256) flow for browser-only key issuance.
 * Normative rules: MODEL_PROVIDER_SYSTEM.md §6.
 */

import { setKey, type KeyStorageMode } from '../secrets/keyStore.ts'

const OPENROUTER_AUTH_URL = 'https://openrouter.ai/auth'
const OPENROUTER_EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys'
const PKCE_STORAGE_KEY = 'bunkai.rag.openrouter_pkce'
const PKCE_TTL_MS = 10 * 60 * 1000

interface PendingPkceState {
  verifier: string
  state: string
  createdAt: number
  storageMode: KeyStorageMode
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  const b64 = btoa(binary)
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function generateCodeVerifier(byteLength: number = 64): string {
  const bytes = new Uint8Array(byteLength)
  globalThis.crypto.getRandomValues(bytes)
  return base64UrlEncode(bytes)
}

export async function computeS256Challenge(verifier: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  )
  return base64UrlEncode(new Uint8Array(digest))
}

export function isPkceStateValid(
  pending: PendingPkceState | null,
  returnedState: string | null,
  now: number = Date.now(),
): boolean {
  if (!pending) return false
  if (now - pending.createdAt > PKCE_TTL_MS) return false
  if (returnedState && returnedState !== pending.state) return false
  return true
}

export async function startOpenRouterConnect(
  storageMode: KeyStorageMode = 'device',
): Promise<void> {
  const verifier = generateCodeVerifier(64)
  const challenge = await computeS256Challenge(verifier)
  const state = generateCodeVerifier(24)

  const pending: PendingPkceState = {
    verifier,
    state,
    createdAt: Date.now(),
    storageMode,
  }
  sessionStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify(pending))

  const callbackUrl = `${window.location.origin}${window.location.pathname}?oauth=openrouter&state=${encodeURIComponent(state)}`
  const authUrl = new URL(OPENROUTER_AUTH_URL)
  authUrl.searchParams.set('callback_url', callbackUrl)
  authUrl.searchParams.set('code_challenge', challenge)
  authUrl.searchParams.set('code_challenge_method', 'S256')

  window.location.assign(authUrl.toString())
}

export async function completeOpenRouterConnect(
  search: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; error?: string }> {
  const params = new URLSearchParams(search)
  if (params.get('oauth') !== 'openrouter') {
    return { ok: false }
  }
  const code = params.get('code')
  const returnedState = params.get('state')

  const raw = sessionStorage.getItem(PKCE_STORAGE_KEY)
  sessionStorage.removeItem(PKCE_STORAGE_KEY)

  let pending: PendingPkceState | null = null
  if (raw) {
    try {
      pending = JSON.parse(raw) as PendingPkceState
    } catch {
      pending = null
    }
  }

  if (!code || !isPkceStateValid(pending, returnedState) || !pending) {
    return {
      ok: false,
      error: 'OpenRouter sign-in expired or did not match. Please try again.',
    }
  }

  try {
    const res = await fetchImpl(OPENROUTER_EXCHANGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        code_verifier: pending.verifier,
        code_challenge_method: 'S256',
      }),
    })
    if (!res.ok) {
      return {
        ok: false,
        error: `OpenRouter key exchange failed (HTTP ${res.status}).`,
      }
    }
    const json = (await res.json()) as { key?: string }
    if (!json.key) {
      return { ok: false, error: 'OpenRouter did not return an API key.' }
    }
    const mode: KeyStorageMode =
      pending.storageMode === 'passphrase' ? 'session' : pending.storageMode
    await setKey('openrouter', json.key, mode)
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'OpenRouter key exchange failed.',
    }
  }
}
