import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AI_SETTINGS_STORAGE_KEY,
  getDefaultAiSettings,
  getSpoilerGuard,
  loadAiSettings,
  mergeAiSettings,
  setSpoilerGuard,
  updateAiSettings,
} from '../src/rag/providers/settings.ts'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null
    },
    setItem(k, v) {
      map.set(k, String(v))
    },
  }
}

test('RAG Settings: defaults merge fills missing fields cleanly', () => {
  const merged = mergeAiSettings({
    version: 1,
    onDeviceOnly: true,
    answerLength: 'short',
    spoilerGuardByDoc: { doc1: true, bad: 'nope' },
  })

  assert.strictEqual(merged.version, 1)
  assert.strictEqual(merged.onDeviceOnly, true)
  assert.strictEqual(merged.answerLength, 'short')
  assert.strictEqual(merged.embeddingPreset, 'standard')
  assert.strictEqual(merged.autoPrepare, false)
  assert.deepStrictEqual(merged.ocr, { enabled: false, languages: ['eng'] })
  assert.deepStrictEqual(merged.spoilerGuardByDoc, { doc1: true })
})

test('RAG Settings: unknown version or non-object falls back to defaults', () => {
  const defaults = getDefaultAiSettings()
  assert.deepStrictEqual(mergeAiSettings({ version: 99, onDeviceOnly: true }), defaults)
  assert.deepStrictEqual(mergeAiSettings(null), defaults)
  assert.deepStrictEqual(mergeAiSettings('bad'), defaults)
  assert.deepStrictEqual(mergeAiSettings(['array']), defaults)
})

test('RAG Settings: load, update, and spoiler guard helpers persist via storage', () => {
  const storage = createMemoryStorage()
  const initial = loadAiSettings(storage)
  assert.strictEqual(initial.useGpu, true)

  updateAiSettings({ embeddingPreset: 'multilingual', autoPrepare: true }, storage)
  const afterUpdate = loadAiSettings(storage)
  assert.strictEqual(afterUpdate.embeddingPreset, 'multilingual')
  assert.strictEqual(afterUpdate.autoPrepare, true)

  assert.strictEqual(getSpoilerGuard('book-a', afterUpdate), false)
  const afterSpoiler = setSpoilerGuard('book-a', true, storage)
  assert.strictEqual(getSpoilerGuard('book-a', afterSpoiler), true)
  assert.ok(storage.getItem(AI_SETTINGS_STORAGE_KEY)?.includes('book-a'))
})
