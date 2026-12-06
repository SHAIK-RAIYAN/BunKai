import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeS256Challenge,
  generateCodeVerifier,
  isPkceStateValid,
} from '../src/rag/providers/oauth/openrouterPkce.ts'

test('PKCE S256 matches RFC 7636 Appendix B test vector', async () => {
  // RFC 7636 Appendix B:
  // code_verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
  // code_challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
  const challenge = await computeS256Challenge(verifier)
  assert.equal(challenge, 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
})

test('PKCE code_verifier length and state expiry validation', () => {
  const v = generateCodeVerifier(64)
  // 64 bytes base64url = 86 chars, URL-safe only
  assert.equal(v.length, 86)
  assert.match(v, /^[A-Za-z0-9_-]+$/)

  const now = 1_700_000_000_000
  const pending = {
    verifier: v,
    state: 'abc123',
    createdAt: now,
    storageMode: 'device',
  }
  assert.equal(isPkceStateValid(pending, 'abc123', now + 5 * 60 * 1000), true)
  assert.equal(isPkceStateValid(pending, 'wrong', now + 1000), false)
  assert.equal(isPkceStateValid(pending, 'abc123', now + 11 * 60 * 1000), false)
})
