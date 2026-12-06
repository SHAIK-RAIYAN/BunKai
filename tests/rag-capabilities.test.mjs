import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyTier, getTierConfig } from '../src/rag/device/capabilities.ts'

test('Device Capabilities: classifyTier classifies desktop and mobile tiers accurately', () => {
  assert.strictEqual(
    classifyTier({ isMobile: false, webgpu: true, shaderF16: true, deviceMemoryGB: 4, cores: 4 }),
    'high',
  )
  assert.strictEqual(
    classifyTier({ isMobile: false, webgpu: false, shaderF16: false, deviceMemoryGB: undefined, cores: 8 }),
    'high',
  )
  assert.strictEqual(
    classifyTier({ isMobile: false, webgpu: false, shaderF16: false, deviceMemoryGB: 4, cores: 4 }),
    'mid',
  )
  assert.strictEqual(
    classifyTier({ isMobile: true, webgpu: true, shaderF16: false, deviceMemoryGB: undefined, cores: 4 }),
    'mid',
  )
  assert.strictEqual(
    classifyTier({ isMobile: true, webgpu: true, shaderF16: true, deviceMemoryGB: 4, cores: 8 }),
    'low',
  )
  assert.strictEqual(
    classifyTier({ isMobile: true, webgpu: false, shaderF16: false, deviceMemoryGB: undefined, cores: undefined }),
    'low',
  )
  assert.strictEqual(
    classifyTier({ isMobile: true, webgpu: false, shaderF16: false, deviceMemoryGB: 6, cores: 8 }),
    'mid',
  )
})

test('Device Capabilities: getTierConfig returns expected resource caps', () => {
  const low = getTierConfig('low')
  const mid = getTierConfig('mid')
  const high = getTierConfig('high')

  assert.strictEqual(low.autoPrepareAllowed, false)
  assert.strictEqual(low.embedWithWebGpuDuringWebLlm, false)
  assert.strictEqual(mid.autoPrepareAllowed, true)
  assert.strictEqual(high.embedWithWebGpuDuringWebLlm, true)
  assert.ok(low.maxLoadedVectors < mid.maxLoadedVectors)
  assert.ok(mid.maxLoadedVectors < high.maxLoadedVectors)
})
