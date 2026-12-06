/**
 * Pure WebCrypto helpers for API key encryption at rest.
 * - Passphrase mode: PBKDF2-SHA-256 (>= 600,000 iterations) + AES-GCM-256.
 * - Device mode: non-extractable AES-GCM-256 CryptoKey stored in IndexedDB.
 * Pure module: relies only on globalThis.crypto.subtle & TextEncoder/TextDecoder.
 */

export const DEFAULT_PBKDF2_ITERATIONS = 600_000

export interface PassphraseEncryptedPayload {
  mode: 'passphrase'
  salt: Uint8Array
  iv: Uint8Array
  ciphertext: Uint8Array
  iterations: number
}

export interface DeviceEncryptedPayload {
  mode: 'device'
  iv: Uint8Array
  ciphertext: Uint8Array
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw new Error('WebCrypto subtle API is unavailable in this environment.')
  }
  return subtle
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(length)
  const arr = new Uint8Array(buf)
  globalThis.crypto.getRandomValues(arr)
  return arr
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return copy
}

async function derivePassphraseKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const subtle = getSubtle()
  const baseKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  )
}

export async function encryptWithPassphrase(
  plaintext: string,
  passphrase: string,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS,
): Promise<PassphraseEncryptedPayload> {
  if (!passphrase) {
    throw new Error('Passphrase is required.')
  }
  const subtle = getSubtle()
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const key = await derivePassphraseKey(passphrase, salt, iterations, ['encrypt'])
  const encoded = new TextEncoder().encode(plaintext)
  const ctBuf = await subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded)
  return {
    mode: 'passphrase',
    salt,
    iv,
    ciphertext: new Uint8Array(ctBuf),
    iterations,
  }
}

export async function decryptWithPassphrase(
  payload: PassphraseEncryptedPayload,
  passphrase: string,
): Promise<string> {
  const subtle = getSubtle()
  const key = await derivePassphraseKey(passphrase, payload.salt, payload.iterations, [
    'decrypt',
  ])
  const ptBuf = await subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(payload.iv) },
    key,
    toArrayBuffer(payload.ciphertext),
  )
  return new TextDecoder().decode(ptBuf)
}

export async function generateDeviceKey(): Promise<CryptoKey> {
  const subtle = getSubtle()
  return subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
}

export async function encryptWithDeviceKey(
  plaintext: string,
  key: CryptoKey,
): Promise<DeviceEncryptedPayload> {
  const subtle = getSubtle()
  const iv = randomBytes(12)
  const ctBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext),
  )
  return {
    mode: 'device',
    iv,
    ciphertext: new Uint8Array(ctBuf),
  }
}

export async function decryptWithDeviceKey(
  payload: DeviceEncryptedPayload,
  key: CryptoKey,
): Promise<string> {
  const subtle = getSubtle()
  const ptBuf = await subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(payload.iv) },
    key,
    toArrayBuffer(payload.ciphertext),
  )
  return new TextDecoder().decode(ptBuf)
}
