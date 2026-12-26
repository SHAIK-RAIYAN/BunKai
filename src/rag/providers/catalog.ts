/**
 * Static provider catalog for BunKai Ask (V1).
 * Normative definitions: MODEL_PROVIDER_SYSTEM.md §3 & §10.
 */

import type { ProviderDefinition } from './types.ts'

export const PROVIDER_CATALOG: ProviderDefinition[] = [
  {
    id: 'webllm',
    displayName: 'On this device',
    adapter: 'webllm',
    auth: ['none'],
    badge: 'on-device',
    freeTier: 'local',
    privacyNote: 'Runs locally on your device using WebGPU. Nothing leaves your browser.',
    suggestedModels: [
      {
        id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
        label: 'Llama 3.2 1B (Compact)',
        free: true,
        note: 'Shared with Word Helper',
      },
      {
        id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
        label: 'Qwen 2.5 1.5B (Balanced)',
        free: true,
      },
      {
        id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',
        label: 'Llama 3.2 3B (Best quality)',
        free: true,
      },
    ],
    capabilities: {
      streaming: true,
      listModels: false,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: false,
    },
  },
  {
    id: 'gemini',
    displayName: 'Google Gemini',
    adapter: 'openai-compatible',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    auth: ['api-key'],
    badge: 'free-tier',
    freeTier: 'yes',
    keyUrl: 'https://aistudio.google.com/apikey',
    termsUrl: 'https://ai.google.dev/gemini-api/terms',
    privacyNote:
      "On Google's free tier, Google may use your prompts and responses to improve its products, and human reviewers may read them. This doesn't apply in the EEA, Switzerland or the UK.",
    suggestedModels: [
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', free: true },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', free: true },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Legacy)', free: true },
    ],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: false,
      // CRITICAL: No extra headers — Google Gemini CORS preflight fails with 403 otherwise
    },
  },
  {
    id: 'openrouter',
    displayName: 'OpenRouter',
    adapter: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    auth: ['oauth-pkce', 'api-key'],
    badge: 'free-tier',
    freeTier: 'yes',
    keyUrl: 'https://openrouter.ai/keys',
    termsUrl: 'https://openrouter.ai/terms',
    privacyNote:
      'OpenRouter routes your request to a model host. Some free models are only available if you allow providers that may train on data in your OpenRouter privacy settings.',
    suggestedModels: [
      { id: 'openrouter/free', label: 'OpenRouter Free Auto-Router', free: true },
    ],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: true,
      extraHeaders: {
        'X-Title': 'BunKai',
      },
    },
    limits: {
      rpm: 20,
    },
  },
  {
    id: 'groq',
    displayName: 'Groq',
    adapter: 'openai-compatible',
    baseUrl: 'https://api.groq.com/openai/v1',
    auth: ['api-key'],
    badge: 'free-tier',
    freeTier: 'yes',
    keyUrl: 'https://console.groq.com/keys',
    termsUrl: 'https://groq.com/terms-of-use/',
    privacyNote: "Check Groq's data policy for how free-tier requests are handled.",
    suggestedModels: [
      { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B', free: true },
      { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B', free: true },
      { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B', free: true },
    ],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: false,
    },
    limits: {
      maxContextBudgetTokens: 2800,
      rpm: 30,
    },
  },
  {
    id: 'cerebras',
    displayName: 'Cerebras',
    adapter: 'openai-compatible',
    baseUrl: 'https://api.cerebras.ai/v1',
    auth: ['api-key'],
    badge: 'free-tier',
    freeTier: 'trial',
    keyUrl: 'https://cloud.cerebras.ai/',
    termsUrl: 'https://cerebras.ai/terms-of-service',
    privacyNote: "Check Cerebras's data policy for how free-tier requests are handled.",
    suggestedModels: [
      { id: 'gpt-oss-120b', label: 'GPT-OSS 120B', free: true },
      { id: 'qwen-3.8-27b', label: 'Qwen 3.8 27B', free: true },
    ],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: false,
    },
    limits: {
      rpm: 5,
    },
  },
  {
    id: 'openai',
    displayName: 'OpenAI',
    adapter: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1',
    auth: ['api-key'],
    badge: 'your-key',
    freeTier: 'no',
    keyUrl: 'https://platform.openai.com/api-keys',
    termsUrl: 'https://openai.com/policies/terms-of-use',
    privacyNote: 'Requests are billed to your account.',
    suggestedModels: [
      { id: 'gpt-6-luna', label: 'GPT-6 Luna' },
      { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
    ],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: true,
    },
  },
  {
    id: 'anthropic',
    displayName: 'Anthropic Claude',
    adapter: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    auth: ['api-key'],
    badge: 'your-key',
    freeTier: 'no',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    termsUrl: 'https://www.anthropic.com/legal/commercial-terms',
    privacyNote: 'Requests are billed to your account.',
    suggestedModels: [
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
    ],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: false,
      sendTopP: false,
      streamOptionsUsage: false,
    },
  },
  {
    id: 'mistral',
    displayName: 'Mistral',
    adapter: 'openai-compatible',
    baseUrl: 'https://api.mistral.ai/v1',
    auth: ['api-key'],
    badge: 'your-key',
    freeTier: 'no',
    keyUrl: 'https://console.mistral.ai/api-keys',
    termsUrl: 'https://mistral.ai/terms/',
    privacyNote: 'Requests are billed to your account.',
    suggestedModels: [{ id: 'mistral-medium-latest', label: 'Mistral Medium' }],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: false,
    },
  },
  {
    id: 'deepseek',
    displayName: 'DeepSeek',
    adapter: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com',
    auth: ['api-key'],
    badge: 'your-key',
    freeTier: 'no',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    termsUrl: 'https://www.deepseek.com/terms',
    privacyNote: 'Requests are billed to your account.',
    suggestedModels: [{ id: 'deepseek-flash', label: 'DeepSeek Flash' }],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: false,
    },
  },
  {
    id: 'xai',
    displayName: 'xAI Grok',
    adapter: 'openai-compatible',
    baseUrl: 'https://api.x.ai/v1',
    auth: ['api-key'],
    badge: 'your-key',
    freeTier: 'no',
    keyUrl: 'https://console.x.ai/',
    termsUrl: 'https://x.ai/legal/terms-of-service',
    privacyNote: 'Requests are billed to your account.',
    suggestedModels: [],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: false,
    },
  },
  {
    id: 'together',
    displayName: 'Together AI',
    adapter: 'openai-compatible',
    baseUrl: 'https://api.together.xyz/v1',
    auth: ['api-key'],
    badge: 'your-key',
    freeTier: 'no',
    keyUrl: 'https://api.together.xyz/settings/api-keys',
    termsUrl: 'https://www.together.ai/terms-of-service',
    privacyNote: 'Requests are billed to your account.',
    suggestedModels: [],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: false,
    },
  },
  {
    id: 'huggingface',
    displayName: 'Hugging Face',
    adapter: 'openai-compatible',
    baseUrl: 'https://router.huggingface.co/v1',
    auth: ['api-key'],
    badge: 'your-key',
    freeTier: 'no',
    keyUrl: 'https://huggingface.co/settings/tokens',
    termsUrl: 'https://huggingface.co/terms-of-service',
    privacyNote: 'Requests are billed to your account.',
    suggestedModels: [],
    capabilities: {
      streaming: true,
      listModels: true,
      jsonMode: true,
      sendTopP: true,
      streamOptionsUsage: false,
    },
  },
]

export function getProviderDefinition(
  providerId: string,
  customConfig?: { displayName?: string; baseUrl?: string },
): ProviderDefinition | undefined {
  const found = PROVIDER_CATALOG.find((p) => p.id === providerId)
  if (found) return found

  if (providerId.startsWith('custom:')) {
    const baseUrl = customConfig?.baseUrl || ''
    let host = 'custom server'
    try {
      if (baseUrl) host = new URL(baseUrl).host
    } catch {
      // Ignore invalid URL
    }
    return {
      id: providerId,
      displayName: customConfig?.displayName || 'Custom endpoint',
      adapter: 'openai-compatible',
      baseUrl: baseUrl.replace(/\/+$/, ''),
      auth: ['api-key', 'none'],
      badge: 'custom',
      freeTier: 'no',
      privacyNote: `Data goes to the server at ${host}. Only use servers you trust.`,
      suggestedModels: [],
      capabilities: {
        streaming: true,
        listModels: true,
        jsonMode: false,
        sendTopP: true,
        streamOptionsUsage: false,
      },
    }
  }

  return undefined
}
