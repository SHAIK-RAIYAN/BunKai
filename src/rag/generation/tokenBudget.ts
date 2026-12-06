import { TOKEN_SAFETY_MARGIN } from '../config.ts'
import type { AnswerStyle } from '../types.ts'

export type TaskKind = 'qa' | 'summary' | 'summary-map' | 'summary-reduce' | 'recap' | 'study' | 'compare' | 'rewrite'

export interface ModelBudgetHint {
  adapterKind: 'openai-compatible' | 'anthropic' | 'webllm' | 'chrome-prompt'
  providerId: string
  modelId: string
  contextWindow?: number
  maxContextBudgetTokens?: number
}

/**
 * Fast, dependency-free token estimator: Math.ceil(chars / 4).
 */
export function estimateTokens(text: string): number {
  if (!text) return 0
  return Math.ceil(text.length / 4)
}

/**
 * Estimates tokens with the 15% safety margin for prompt budget accounting.
 */
export function estimateTokensWithMargin(text: string): number {
  return Math.ceil(estimateTokens(text) * TOKEN_SAFETY_MARGIN)
}

function isLocalLargeTier(modelId: string): boolean {
  return /(?:1\.5b|3b|4b|7b|8b)/i.test(modelId)
}

export function contextBudgetTokens(model: ModelBudgetHint, task: TaskKind): number {
  if (model.adapterKind === 'webllm') {
    if (task === 'summary-map') return 1400
    return isLocalLargeTier(model.modelId) ? 1800 : 1600
  }

  if (model.adapterKind === 'chrome-prompt') {
    return 1200
  }

  const windowSize = model.contextWindow && model.contextWindow > 0 ? model.contextWindow : 32000
  let budget =
    task === 'summary-map'
      ? Math.min(2400, Math.floor(0.5 * windowSize))
      : Math.min(6000, Math.floor(0.5 * windowSize))

  if (model.maxContextBudgetTokens && model.maxContextBudgetTokens > 0) {
    budget = Math.min(budget, model.maxContextBudgetTokens)
  }

  return budget
}

export function maxAnswerTokens(model: ModelBudgetHint, style: AnswerStyle = 'concise', task: TaskKind = 'qa'): number {
  if (task === 'rewrite') return 60
  if (task === 'summary-map') return 350
  if (task === 'summary-reduce' || task === 'summary' || task === 'recap') return 700
  if (task === 'study') return 1200

  if (model.adapterKind === 'webllm') {
    return isLocalLargeTier(model.modelId) ? 500 : 450
  }

  if (model.providerId === 'groq' && model.maxContextBudgetTokens) {
    return 600
  }

  if (style === 'concise') return 450
  if (style === 'detailed') return 1400
  return 900
}
