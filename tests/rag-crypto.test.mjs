import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PBKDF2_ITERATIONS,
  decryptWithDeviceKey,
  decryptWithPassphrase,
  encryptWithDeviceKey,
  encryptWithPassphrase,
  generateDeviceKey,
} from '../src/rag/providers/secrets/crypto.ts'

test('Crypto: passphrase encrypt/decrypt round-trip and wrong passphrase failure', async () => {
  assert.ok(DEFAULT_PBKDF2_ITERATIONS >= 600_000)
  const secret = 'sk-test-secret-key-987654'
  // Use 600,000 iterations to verify real PBKDF2 default
  const encrypted = await encryptWithPassphrase(secret, 'correct-horse-battery-staple')
  assert.equal(encrypted.mode, 'passphrase')
  assert.equal(encrypted.iterations, 600_000)

  const decrypted = await decryptWithPassphrase(encrypted, 'correct-horse-battery-staple')
  assert.equal(decrypted, secret)

  await assert.rejects(() => decryptWithPassphrase(encrypted, 'wrong-passphrase'))
})

test('Crypto: non-extractable device key encrypt/decrypt round-trip', async () => {
  const key = await generateDeviceKey()
  assert.equal(key.extractable, false)

  const secret = 'AIzaTestDeviceBoundKey12345'
  const encrypted = await encryptWithDeviceKey(secret, key)
  assert.equal(encrypted.mode, 'device')

  const decrypted = await decryptWithDeviceKey(encrypted, key)
  assert.equal(decrypted, secret)
})
