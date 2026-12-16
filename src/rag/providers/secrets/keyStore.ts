/**
 * API key & credential vault for BunKai Ask.
 * Keys are NEVER stored in localStorage, React state, props, URLs, or logs.
 * Normative rules: SECURITY_AND_PRIVACY.md §4 & MODEL_PROVIDER_SYSTEM.md §7.
 */

import { getDB } from '../../../lib/db.ts'
import { RAG_STORES } from '../../db/migrations.ts'
import {
  decryptWithDeviceKey,
  decryptWithPassphrase,
  encryptWithDeviceKey,
  encryptWithPassphrase,
  generateDeviceKey,
} from './crypto.ts'

export type KeyStorageMode = 'memory' | 'session' | 'device' | 'passphrase'

const DEVICE_KEY_RECORD_ID = '__device_wrap_key__'
const SESSION_STORAGE_KEY = 'bunkai.rag.session_keys'

interface StoredSecretRecord {
  providerId: string
  mode: 'device' | 'passphrase'
  iv: Uint8Array
  ciphertext: Uint8Array
  salt?: Uint8Array
  iterations?: number
  last4: string
  updatedAt: number
}

interface StoredDeviceKeyRecord {
  providerId: typeof DEVICE_KEY_RECORD_ID
  key: CryptoKey
  updatedAt: number
}

type SecretStoreEntry = StoredSecretRecord | StoredDeviceKeyRecord

const memoryKeys = new Map<string, string>()

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.SECRETS], 'readonly')
    const req = tx.objectStore(RAG_STORES.SECRETS).get(key)
    req.onsuccess = () => resolve(req.result as T | undefined)
    req.onerror = () => reject(req.error)
  })
}

async function idbPut(value: SecretStoreEntry): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.SECRETS], 'readwrite')
    tx.objectStore(RAG_STORES.SECRETS).put(value)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function idbDelete(key: string): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.SECRETS], 'readwrite')
    tx.objectStore(RAG_STORES.SECRETS).delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function idbGetAll(): Promise<SecretStoreEntry[]> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.SECRETS], 'readonly')
    const req = tx.objectStore(RAG_STORES.SECRETS).getAll()
    req.onsuccess = () => resolve((req.result as SecretStoreEntry[]) || [])
    req.onerror = () => reject(req.error)
  })
}

async function idbClear(): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.SECRETS], 'readwrite')
    tx.objectStore(RAG_STORES.SECRETS).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

function readSessionMap(): Record<string, string> {
  if (typeof sessionStorage === 'undefined') return {}
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, string>
    }
  } catch {
    // Ignore parse error
  }
  return {}
}

function writeSessionMap(map: Record<string, string>): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore quota errors
  }
}

function computeLast4(apiKey: string): string {
  const trimmed = apiKey.trim()
  return trimmed.length <= 4 ? trimmed : trimmed.slice(-4)
}

async function getOrCreateDeviceWrapKey(): Promise<CryptoKey> {
  const existing = await idbGet<StoredDeviceKeyRecord>(DEVICE_KEY_RECORD_ID)
  if (existing?.key) {
    return existing.key
  }
  const key = await generateDeviceKey()
  await idbPut({
    providerId: DEVICE_KEY_RECORD_ID,
    key,
    updatedAt: Date.now(),
  })
  return key
}

export async function setKey(
  providerId: string,
  apiKey: string,
  mode: KeyStorageMode,
  passphrase?: string,
): Promise<void> {
  const cleanKey = apiKey.trim()
  if (!cleanKey) {
    await deleteKey(providerId)
    return
  }

  memoryKeys.delete(providerId)
  const sessionMap = readSessionMap()
  if (providerId in sessionMap) {
    delete sessionMap[providerId]
    writeSessionMap(sessionMap)
  }

  if (mode === 'memory') {
    memoryKeys.set(providerId, cleanKey)
    await idbDelete(providerId)
    return
  }

  if (mode === 'session') {
    sessionMap[providerId] = cleanKey
    writeSessionMap(sessionMap)
    await idbDelete(providerId)
    return
  }

  const last4 = computeLast4(cleanKey)

  if (mode === 'device') {
    const wrapKey = await getOrCreateDeviceWrapKey()
    const encrypted = await encryptWithDeviceKey(cleanKey, wrapKey)
    await idbPut({
      providerId,
      mode: 'device',
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext,
      last4,
      updatedAt: Date.now(),
    })
    return
  }

  if (!passphrase) {
    throw new Error('Passphrase is required to save an encrypted key.')
  }
  const encrypted = await encryptWithPassphrase(cleanKey, passphrase)
  await idbPut({
    providerId,
    mode: 'passphrase',
    iv: encrypted.iv,
    ciphertext: encrypted.ciphertext,
    salt: encrypted.salt,
    iterations: encrypted.iterations,
    last4,
    updatedAt: Date.now(),
  })
  memoryKeys.set(providerId, cleanKey)
}

export async function getKey(
  providerId: string,
  passphrase?: string,
): Promise<string | null> {
  const mem = memoryKeys.get(providerId)
  if (mem) return mem

  const sessionMap = readSessionMap()
  if (sessionMap[providerId]) {
    return sessionMap[providerId]
  }

  const record = await idbGet<StoredSecretRecord>(providerId)
  if (!record) return null

  if (record.mode === 'device') {
    const wrap = await idbGet<StoredDeviceKeyRecord>(DEVICE_KEY_RECORD_ID)
    if (!wrap?.key) return null
    try {
      return await decryptWithDeviceKey(
        { mode: 'device', iv: record.iv, ciphertext: record.ciphertext },
        wrap.key,
      )
    } catch {
      return null
    }
  }

  if (record.mode === 'passphrase' && passphrase && record.salt && record.iterations) {
    try {
      const plaintext = await decryptWithPassphrase(
        {
          mode: 'passphrase',
          salt: record.salt,
          iv: record.iv,
          ciphertext: record.ciphertext,
          iterations: record.iterations,
        },
        passphrase,
      )
      memoryKeys.set(providerId, plaintext)
      return plaintext
    } catch {
      return null
    }
  }

  return null
}

export async function getKeyMeta(providerId: string): Promise<{
  hasKey: boolean
  last4?: string
  mode?: KeyStorageMode
  locked?: boolean
}> {
  const mem = memoryKeys.get(providerId)
  const sessionMap = readSessionMap()

  const record = await idbGet<StoredSecretRecord>(providerId)

  if (record) {
    return {
      hasKey: true,
      last4: record.last4,
      mode: record.mode,
      locked: record.mode === 'passphrase' && !mem,
    }
  }
  if (mem) {
    return { hasKey: true, last4: computeLast4(mem), mode: 'memory', locked: false }
  }
  if (sessionMap[providerId]) {
    return {
      hasKey: true,
      last4: computeLast4(sessionMap[providerId]),
      mode: 'session',
      locked: false,
    }
  }
  return { hasKey: false }
}

export async function hasKey(providerId: string): Promise<boolean> {
  const meta = await getKeyMeta(providerId)
  return meta.hasKey
}

export async function deleteKey(providerId: string): Promise<void> {
  memoryKeys.delete(providerId)
  const sessionMap = readSessionMap()
  if (providerId in sessionMap) {
    delete sessionMap[providerId]
    writeSessionMap(sessionMap)
  }
  await idbDelete(providerId)
}

export async function unlockAllWithPassphrase(passphrase: string): Promise<number> {
  const all = await idbGetAll()
  let unlocked = 0
  for (const item of all) {
    if (item.providerId === DEVICE_KEY_RECORD_ID) continue
    const rec = item as StoredSecretRecord
    if (rec.mode !== 'passphrase' || !rec.salt || !rec.iterations) continue
    const pt = await decryptWithPassphrase(
      {
        mode: 'passphrase',
        salt: rec.salt,
        iv: rec.iv,
        ciphertext: rec.ciphertext,
        iterations: rec.iterations,
      },
      passphrase,
    )
    memoryKeys.set(rec.providerId, pt)
    unlocked += 1
  }
  return unlocked
}

export function lockPassphrase(): void {
  memoryKeys.clear()
}

export async function forgetAllKeys(): Promise<void> {
  memoryKeys.clear()
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY)
    } catch {
      // Ignore
    }
  }
  await idbClear()
}
