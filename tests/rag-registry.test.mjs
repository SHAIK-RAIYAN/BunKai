import test from 'node:test'
import assert from 'node:assert/strict'
import { getDefaultAiSettings } from '../src/rag/providers/settings.ts'
import { resolveSelection } from '../src/rag/providers/registry.ts'

test('Registry: onDeviceOnly forces webllm even if cloud provider is configured', async () => {
  const settings = getDefaultAiSettings()
  settings.onDeviceOnly = true
  settings.models.default = { providerId: 'gemini', modelId: 'gemini-3.5-flash-lite' }
  settings.providers.gemini = {
    providerId: 'gemini',
    enabled: true,
    consentGiven: true,
  }

  const sel = await resolveSelection(settings, 'chat', {
    hasKeyFn: async () => true,
    getKeyFn: async () => 'AIzaTestKey12345678',
    webGpuAvailableFn: async () => true,
  })

  assert.ok(sel)
  assert.equal(sel.provider.id, 'webllm')
  assert.equal(sel.badge, 'on-device')
})

test('Registry: blocks cloud providers without consentGiven', async () => {
  const settings = getDefaultAiSettings()
  settings.onDeviceOnly = false
  settings.models.default = { providerId: 'gemini', modelId: 'gemini-3.5-flash-lite' }
  settings.providers.gemini = {
    providerId: 'gemini',
    enabled: true,
    consentGiven: false,
  }

  const sel = await resolveSelection(settings, 'chat', {
    hasKeyFn: async () => true,
    getKeyFn: async () => 'AIzaTestKey12345678',
    webGpuAvailableFn: async () => false,
  })

  assert.equal(sel, null)
})

test('Registry: resolves consented cloud provider with key and summary task override', async () => {
  const settings = getDefaultAiSettings()
  settings.onDeviceOnly = false
  settings.models.default = { providerId: 'anthropic', modelId: 'claude-haiku-4-5' }
  settings.models.summary = { providerId: 'gemini', modelId: 'gemini-3.5-flash-lite' }
  settings.providers.anthropic = {
    providerId: 'anthropic',
    enabled: true,
    consentGiven: true,
  }
  settings.providers.gemini = {
    providerId: 'gemini',
    enabled: true,
    consentGiven: true,
  }

  const chatSel = await resolveSelection(settings, 'chat', {
    hasKeyFn: async () => true,
    getKeyFn: async (id) => `key-for-${id}`,
    webGpuAvailableFn: async () => true,
  })
  assert.equal(chatSel?.provider.id, 'anthropic')
  assert.equal(await chatSel?.credentials(), 'key-for-anthropic')

  const taskSel = await resolveSelection(settings, 'task', {
    hasKeyFn: async () => true,
    getKeyFn: async (id) => `key-for-${id}`,
    webGpuAvailableFn: async () => true,
  })
  assert.equal(taskSel?.provider.id, 'gemini')
  assert.equal(taskSel?.modelId, 'gemini-3.5-flash-lite')
})
