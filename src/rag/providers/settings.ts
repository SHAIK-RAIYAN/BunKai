/**
 * Non-secret AI settings stored in localStorage ('bunkai_ai_settings').
 * API keys are NEVER stored here (see secrets/keyStore.ts).
 */

export const AI_SETTINGS_STORAGE_KEY = 'bunkai_ai_settings'

export interface ProviderConfig {
  providerId: string
  enabled: boolean
  modelId?: string
  baseUrl?: string
  displayName?: string
  consentGiven?: boolean
  lastTest?: { ok: boolean; at: number; message?: string; modelCount?: number }
}

export interface ModelRef {
  providerId: string
  modelId: string
}

export interface AiSettingsV1 {
  version: 1
  models: {
    default?: ModelRef
    fallback?: ModelRef
    summary?: ModelRef
  }
  providers: Record<string, ProviderConfig>
  onDeviceOnly: boolean
  previewBeforeSend: boolean
  answerLength: 'short' | 'medium' | 'long'
  embeddingPreset: 'standard' | 'multilingual'
  autoPrepare: boolean
  useGpu: boolean
  ocr: { enabled: boolean; languages: string[] }
  keyStorage: 'memory' | 'session' | 'device'
  passphraseProtected: boolean
  persistRequested: boolean
  spoilerGuardByDoc: Record<string, boolean>
  dismissedHints: string[]
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function getDefaultAiSettings(): AiSettingsV1 {
  return {
    version: 1,
    models: {},
    providers: {},
    onDeviceOnly: false,
    previewBeforeSend: false,
    answerLength: 'medium',
    embeddingPreset: 'standard',
    autoPrepare: false,
    useGpu: true,
    ocr: { enabled: false, languages: ['eng'] },
    keyStorage: 'device',
    passphraseProtected: false,
    persistRequested: false,
    spoilerGuardByDoc: {},
    dismissedHints: [],
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function mergeAiSettings(raw: unknown): AiSettingsV1 {
  const defaults = getDefaultAiSettings()
  if (!isPlainObject(raw) || raw.version !== 1) {
    return defaults
  }

  const answerLength =
    raw.answerLength === 'short' || raw.answerLength === 'medium' || raw.answerLength === 'long'
      ? raw.answerLength
      : defaults.answerLength

  const embeddingPreset =
    raw.embeddingPreset === 'standard' || raw.embeddingPreset === 'multilingual'
      ? raw.embeddingPreset
      : defaults.embeddingPreset

  const keyStorage =
    raw.keyStorage === 'memory' || raw.keyStorage === 'session' || raw.keyStorage === 'device'
      ? raw.keyStorage
      : defaults.keyStorage

  const ocrRaw = isPlainObject(raw.ocr) ? raw.ocr : {}
  const ocrLanguages = Array.isArray(ocrRaw.languages)
    ? ocrRaw.languages.filter((l): l is string => typeof l === 'string' && l.length > 0)
    : defaults.ocr.languages

  const modelsRaw = isPlainObject(raw.models) ? raw.models : {}
  const parseModelRef = (v: unknown): ModelRef | undefined => {
    if (!isPlainObject(v)) return undefined
    if (typeof v.providerId === 'string' && typeof v.modelId === 'string') {
      return { providerId: v.providerId, modelId: v.modelId }
    }
    return undefined
  }

  const providers: Record<string, ProviderConfig> = {}
  if (isPlainObject(raw.providers)) {
    for (const [key, val] of Object.entries(raw.providers)) {
      if (isPlainObject(val) && typeof val.providerId === 'string') {
        providers[key] = {
          providerId: val.providerId,
          enabled: Boolean(val.enabled),
          modelId: typeof val.modelId === 'string' ? val.modelId : undefined,
          baseUrl: typeof val.baseUrl === 'string' ? val.baseUrl : undefined,
          displayName: typeof val.displayName === 'string' ? val.displayName : undefined,
          consentGiven: typeof val.consentGiven === 'boolean' ? val.consentGiven : undefined,
          lastTest: isPlainObject(val.lastTest)
            ? {
                ok: Boolean(val.lastTest.ok),
                at: typeof val.lastTest.at === 'number' ? val.lastTest.at : 0,
                message: typeof val.lastTest.message === 'string' ? val.lastTest.message : undefined,
                modelCount:
                  typeof val.lastTest.modelCount === 'number' ? val.lastTest.modelCount : undefined,
              }
            : undefined,
        }
      }
    }
  }

  const spoilerGuardByDoc: Record<string, boolean> = {}
  if (isPlainObject(raw.spoilerGuardByDoc)) {
    for (const [docId, val] of Object.entries(raw.spoilerGuardByDoc)) {
      if (typeof val === 'boolean') {
        spoilerGuardByDoc[docId] = val
      }
    }
  }

  const dismissedHints = Array.isArray(raw.dismissedHints)
    ? raw.dismissedHints.filter((h): h is string => typeof h === 'string')
    : []

  return {
    version: 1,
    models: {
      default: parseModelRef(modelsRaw.default),
      fallback: parseModelRef(modelsRaw.fallback),
      summary: parseModelRef(modelsRaw.summary),
    },
    providers,
    onDeviceOnly: typeof raw.onDeviceOnly === 'boolean' ? raw.onDeviceOnly : defaults.onDeviceOnly,
    previewBeforeSend:
      typeof raw.previewBeforeSend === 'boolean' ? raw.previewBeforeSend : defaults.previewBeforeSend,
    answerLength,
    embeddingPreset,
    autoPrepare: typeof raw.autoPrepare === 'boolean' ? raw.autoPrepare : defaults.autoPrepare,
    useGpu: typeof raw.useGpu === 'boolean' ? raw.useGpu : defaults.useGpu,
    ocr: {
      enabled: typeof ocrRaw.enabled === 'boolean' ? ocrRaw.enabled : defaults.ocr.enabled,
      languages: ocrLanguages.length > 0 ? ocrLanguages : defaults.ocr.languages,
    },
    keyStorage,
    passphraseProtected:
      typeof raw.passphraseProtected === 'boolean'
        ? raw.passphraseProtected
        : defaults.passphraseProtected,
    persistRequested:
      typeof raw.persistRequested === 'boolean' ? raw.persistRequested : defaults.persistRequested,
    spoilerGuardByDoc,
    dismissedHints,
  }
}

function defaultStorage(): StorageLike | undefined {
  return typeof localStorage !== 'undefined' ? localStorage : undefined
}

export function loadAiSettings(storage: StorageLike | undefined = defaultStorage()): AiSettingsV1 {
  if (!storage) return getDefaultAiSettings()
  try {
    const raw = storage.getItem(AI_SETTINGS_STORAGE_KEY)
    if (!raw) return getDefaultAiSettings()
    return mergeAiSettings(JSON.parse(raw))
  } catch {
    return getDefaultAiSettings()
  }
}

const settingsListeners = new Set<() => void>()

export function subscribeAiSettings(listener: () => void): () => void {
  settingsListeners.add(listener)
  return () => {
    settingsListeners.delete(listener)
  }
}

export function saveAiSettings(
  settings: AiSettingsV1,
  storage: StorageLike | undefined = defaultStorage(),
): void {
  if (!storage) return
  try {
    storage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage write errors (e.g., private browsing quota)
  }
  for (const listener of settingsListeners) {
    try {
      listener()
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function updateAiSettings(
  patch: Partial<Omit<AiSettingsV1, 'version'>>,
  storage: StorageLike | undefined = defaultStorage(),
): AiSettingsV1 {
  const current = loadAiSettings(storage)
  const next: AiSettingsV1 = {
    ...current,
    ...patch,
    version: 1,
  }
  saveAiSettings(next, storage)
  return next
}

export function getSpoilerGuard(documentId: string, settings: AiSettingsV1): boolean {
  return Boolean(settings.spoilerGuardByDoc[documentId])
}

export function setSpoilerGuard(
  documentId: string,
  enabled: boolean,
  storage: StorageLike | undefined = defaultStorage(),
): AiSettingsV1 {
  const current = loadAiSettings(storage)
  return updateAiSettings(
    {
      spoilerGuardByDoc: {
        ...current.spoilerGuardByDoc,
        [documentId]: enabled,
      },
    },
    storage,
  )
}
