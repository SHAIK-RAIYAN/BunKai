import test from 'node:test'
import assert from 'node:assert/strict'
import {
  contextBudgetTokens,
  estimateTokens,
  estimateTokensWithMargin,
  maxAnswerTokens,
} from '../src/rag/generation/tokenBudget.ts'

test('Token Budget: estimateTokens and safety margin', () => {
  assert.strictEqual(estimateTokens(''), 0)
  assert.strictEqual(estimateTokens('abcd'), 1)
  assert.strictEqual(estimateTokens('abcde'), 2)
  assert.strictEqual(estimateTokensWithMargin('a'.repeat(400)), 115)
})

test('Token Budget: per-model budgets respect WebLLM, Groq, and Cloud windows', () => {
  const local1B = {
    adapterKind: 'webllm',
    providerId: 'webllm',
    modelId: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
    contextWindow: 4096,
  }
  const local3B = {
    adapterKind: 'webllm',
    providerId: 'webllm',
    modelId: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',
    contextWindow: 4096,
  }
  const groq = {
    adapterKind: 'openai-compatible',
    providerId: 'groq',
    modelId: 'openai/gpt-oss-120b',
    contextWindow: 8192,
    maxContextBudgetTokens: 2800,
  }
  const cloud = {
    adapterKind: 'openai-compatible',
    providerId: 'gemini',
    modelId: 'gemini-3.5-flash-lite',
    contextWindow: 128000,
  }

  assert.strictEqual(contextBudgetTokens(local1B, 'qa'), 1600)
  assert.strictEqual(contextBudgetTokens(local3B, 'qa'), 1800)
  assert.strictEqual(contextBudgetTokens(local1B, 'summary-map'), 1400)
  assert.strictEqual(contextBudgetTokens(groq, 'qa'), 2800)
  assert.strictEqual(contextBudgetTokens(cloud, 'qa'), 6000)
  assert.strictEqual(contextBudgetTokens(cloud, 'summary-map'), 2400)

  assert.strictEqual(maxAnswerTokens(local1B, 'concise', 'qa'), 450)
  assert.strictEqual(maxAnswerTokens(groq, 'detailed', 'qa'), 600)
  assert.strictEqual(maxAnswerTokens(cloud, 'detailed', 'qa'), 1400)
  assert.strictEqual(maxAnswerTokens(cloud, 'concise', 'study'), 1200)
})
