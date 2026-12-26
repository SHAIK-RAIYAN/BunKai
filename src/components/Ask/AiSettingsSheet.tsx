import { ExternalLink, KeyRound, Loader2, Lock, RefreshCw, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { countChats, deleteAllChats } from '../../rag/chat/chatStore'
import { clearRagData, getAllRagDocs } from '../../rag/db/ragDb'
import { ingestController } from '../../rag/ingest/ingestController'
import { OCR_LANGUAGES, fetchLanguageSizeBytes } from '../../rag/ocr/ocrService'
import { PROVIDER_CATALOG, getProviderDefinition } from '../../rag/providers/catalog'
import { startOpenRouterConnect } from '../../rag/providers/oauth/openrouterPkce'
import { getAdapter } from '../../rag/providers/registry'
import {
  deleteKey,
  forgetAllKeys,
  getKey,
  getKeyMeta,
  hasKey,
  setKey,
  unlockAllWithPassphrase,
  type KeyStorageMode,
} from '../../rag/providers/secrets/keyStore'
import {
  loadAiSettings,
  updateAiSettings,
  type AiSettingsV1,
  type ProviderConfig,
} from '../../rag/providers/settings'
import type { ModelInfo } from '../../rag/providers/types'
import type { RagDocRecord } from '../../rag/types'
import { localEngineManager } from '../../services/localEngineManager'
import { SelectDropdown, type SelectOption } from './SelectDropdown'
import { getAskSurfaceClasses } from './themeTokens'

type SettingsTab = 'setup' | 'advanced' | 'storage'

interface AiSettingsSheetProps {
  isOpen: boolean
  onClose: () => void
  onSettingsChanged?: (settings: AiSettingsV1) => void
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function AiSettingsSheet({
  isOpen,
  onClose,
  onSettingsChanged,
}: AiSettingsSheetProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  const [tab, setTab] = useState<SettingsTab>('setup')
  const [settings, setSettings] = useState<AiSettingsV1>(() => loadAiSettings())
  const [selectedProviderId, setSelectedProviderId] = useState<string>(() => {
    const cur = loadAiSettings()
    if (cur.onDeviceOnly) return 'webllm'
    return cur.models.default?.providerId ?? 'search-only'
  })

  // Provider connection & live model cache per providerId
  const [keyMap, setKeyMap] = useState<Record<string, boolean>>({})
  const [keyMeta, setKeyMeta] = useState<{ hasKey: boolean; last4?: string; locked?: boolean }>({
    hasKey: false,
  })
  const [keyInput, setKeyInput] = useState('')
  const [webGpuOk, setWebGpuOk] = useState(true)
  const [connecting, setConnecting] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [liveModelsByProvider, setLiveModelsByProvider] = useState<Record<string, ModelInfo[]>>({})

  // Advanced / Storage states
  const [confirmWipe, setConfirmWipe] = useState(false)
  const [passphrase, setPassphrase] = useState('')
  const [unlockMsg, setUnlockMsg] = useState<string | null>(null)
  const [langSizes, setLangSizes] = useState<Record<string, number | null>>({})
  const [docs, setDocs] = useState<RagDocRecord[]>([])
  const [chatCounts, setChatCounts] = useState<{ threads: number; messages: number }>({
    threads: 0,
    messages: 0,
  })
  const [storageInfo, setStorageInfo] = useState<{
    usage?: number
    quota?: number
    persisted?: boolean
  }>({})

  const patchSettings = useCallback(
    (patch: Partial<Omit<AiSettingsV1, 'version'>>) => {
      const next = updateAiSettings(patch)
      setSettings(next)
      onSettingsChanged?.(next)
      return next
    },
    [onSettingsChanged],
  )

  const refreshKeyStates = useCallback(async (focusProviderId: string) => {
    const entries = await Promise.all(
      PROVIDER_CATALOG.map(async (p) => [p.id, await hasKey(p.id)] as const),
    )
    setKeyMap(Object.fromEntries(entries))
    if (focusProviderId !== 'search-only' && focusProviderId !== 'webllm') {
      const meta = await getKeyMeta(focusProviderId)
      setKeyMeta(meta)
    } else {
      setKeyMeta({ hasKey: false })
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const latest = loadAiSettings()
    setSettings(latest)
    setStatusMsg(null)
    setKeyInput('')
    const focusPid = latest.onDeviceOnly
      ? 'webllm'
      : latest.models.default?.providerId ?? 'search-only'
    setSelectedProviderId(focusPid)
    void refreshKeyStates(focusPid)
    void localEngineManager.checkWebGPUSupport().then((res) => setWebGpuOk(res.supported))

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [isOpen, onClose, refreshKeyStates])

  // Refresh key metadata and auto-fetch models when switching provider dropdown
  useEffect(() => {
    if (!isOpen) return
    setStatusMsg(null)
    setKeyInput('')
    void refreshKeyStates(selectedProviderId)
  }, [isOpen, selectedProviderId, refreshKeyStates])

  const keyMode: KeyStorageMode = settings.passphraseProtected
    ? 'passphrase'
    : settings.keyStorage

  const fetchLiveModels = useCallback(
    async (providerId: string, explicitKey?: string | null) => {
      const def = getProviderDefinition(providerId, settings.providers[providerId])
      if (!def || !def.capabilities.listModels) return []
      const adapter = getAdapter(def.adapter)
      if (!adapter.listModels) return []
      setLoadingModels(true)
      try {
        const apiKey =
          explicitKey !== undefined ? explicitKey : await getKey(providerId, passphrase || undefined)
        if (def.auth.includes('api-key') && !def.auth.includes('none') && !apiKey) {
          return []
        }
        const cfg: ProviderConfig = settings.providers[providerId] ?? {
          providerId,
          enabled: true,
        }
        const list = await adapter.listModels(cfg, apiKey, new AbortController().signal)
        setLiveModelsByProvider((prev) => ({ ...prev, [providerId]: list }))
        return list
      } catch (err) {
        setStatusMsg({
          ok: false,
          text: err instanceof Error ? err.message : 'Could not load model list.',
        })
        return []
      } finally {
        setLoadingModels(false)
      }
    },
    [passphrase, settings.providers],
  )

  useEffect(() => {
    if (
      !isOpen ||
      selectedProviderId === 'search-only' ||
      selectedProviderId === 'webllm' ||
      !keyMeta.hasKey ||
      keyMeta.locked ||
      liveModelsByProvider[selectedProviderId]
    ) {
      return
    }
    void fetchLiveModels(selectedProviderId)
  }, [isOpen, selectedProviderId, keyMeta.hasKey, keyMeta.locked, liveModelsByProvider, fetchLiveModels])

  const refreshStorage = async () => {
    const [allDocs, chats] = await Promise.all([getAllRagDocs(), countChats()])
    setDocs(allDocs)
    setChatCounts(chats)
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate()
      const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : undefined
      setStorageInfo({ usage: est.usage, quota: est.quota, persisted })
    }
  }

  useEffect(() => {
    if (!isOpen || tab !== 'storage') return
    void Promise.all([getAllRagDocs(), countChats()]).then(async ([allDocs, chats]) => {
      setDocs(allDocs)
      setChatCounts(chats)
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        const est = await navigator.storage.estimate()
        const persisted = navigator.storage.persisted
          ? await navigator.storage.persisted()
          : undefined
        setStorageInfo({ usage: est.usage, quota: est.quota, persisted })
      }
    })
  }, [isOpen, tab])

  const providerOptions = useMemo<SelectOption[]>(() => {
    const opts: SelectOption[] = [
      {
        value: 'search-only',
        label: 'Passage search only',
        description: 'Instant local quotes — no AI key needed',
        badge: 'Local',
      },
      {
        value: 'webllm',
        label: 'On-device AI',
        description: webGpuOk
          ? 'Runs privately in your browser via WebGPU'
          : 'Needs WebGPU (not supported in this browser)',
        badge: 'On device',
      },
    ]

    for (const p of PROVIDER_CATALOG) {
      if (p.id === 'webllm') continue
      const isConnected = Boolean(keyMap[p.id])
      opts.push({
        value: p.id,
        label: p.displayName,
        description: isConnected
          ? 'API key saved on this device'
          : p.freeTier === 'yes'
            ? 'Free tier available with your API key'
            : 'Uses your API key',
        badge: isConnected ? 'Connected' : p.freeTier === 'yes' ? 'Free tier' : undefined,
        badgeTone: isConnected ? 'success' : 'neutral',
      })
    }
    return opts
  }, [keyMap, webGpuOk])

  const activeProviderDef = useMemo(
    () =>
      selectedProviderId !== 'search-only'
        ? getProviderDefinition(selectedProviderId, settings.providers[selectedProviderId])
        : undefined,
    [selectedProviderId, settings.providers],
  )

  const currentProviderModels = useMemo<SelectOption[]>(() => {
    if (!activeProviderDef) return []
    const live = liveModelsByProvider[activeProviderDef.id] ?? []
    const merged = new Map<string, SelectOption>()

    for (const m of activeProviderDef.suggestedModels) {
      merged.set(m.id, {
        value: m.id,
        label: m.label,
        badge: m.free ? 'Free tier' : undefined,
      })
    }
    for (const m of live) {
      if (!merged.has(m.id)) {
        merged.set(m.id, {
          value: m.id,
          label: m.label,
          badge: m.free ? 'Free' : undefined,
        })
      }
    }
    return Array.from(merged.values())
  }, [activeProviderDef, liveModelsByProvider])

  const selectedModelForCurrentProvider = useMemo(() => {
    if (!activeProviderDef) return ''
    if (settings.models.default?.providerId === activeProviderDef.id) {
      return settings.models.default.modelId
    }
    return (
      settings.providers[activeProviderDef.id]?.modelId ||
      currentProviderModels[0]?.value ||
      ''
    )
  }, [activeProviderDef, settings.models.default, settings.providers, currentProviderModels])

  if (!isOpen) return null

  const activateModel = (providerId: string, modelId: string) => {
    const prevCfg = settings.providers[providerId] ?? { providerId, enabled: true }
    const isCloud = providerId !== 'webllm'
    patchSettings({
      onDeviceOnly: providerId === 'webllm' ? settings.onDeviceOnly : false,
      models: { ...settings.models, default: { providerId, modelId } },
      providers: {
        ...settings.providers,
        [providerId]: {
          ...prevCfg,
          enabled: true,
          modelId,
          consentGiven: isCloud ? true : prevCfg.consentGiven,
        },
      },
    })
  }

  const handleProviderChange = (nextPid: string) => {
    setSelectedProviderId(nextPid)
    setStatusMsg(null)
    if (nextPid === 'search-only') {
      patchSettings({
        onDeviceOnly: false,
        models: { ...settings.models, default: undefined },
      })
      return
    }
    const def = getProviderDefinition(nextPid, settings.providers[nextPid])
    const savedModel = settings.providers[nextPid]?.modelId || def?.suggestedModels[0]?.id
    if (nextPid === 'webllm' && savedModel) {
      activateModel('webllm', savedModel)
    } else if (keyMap[nextPid] && savedModel) {
      activateModel(nextPid, savedModel)
    }
  }

  const handleConnectAndSaveKey = async () => {
    if (!activeProviderDef) return
    const trimmed = keyInput.trim()
    if (!trimmed) return
    setConnecting(true)
    setStatusMsg(null)
    try {
      await setKey(activeProviderDef.id, trimmed, keyMode, passphrase || undefined)
      setKeyInput('')
      await refreshKeyStates(activeProviderDef.id)

      const adapter = getAdapter(activeProviderDef.adapter)
      const cfg = settings.providers[activeProviderDef.id] ?? {
        providerId: activeProviderDef.id,
        enabled: true,
      }
      const res = await adapter.testConnection(cfg, trimmed, new AbortController().signal)
      if (res.models && res.models.length > 0) {
        setLiveModelsByProvider((prev) => ({
          ...prev,
          [activeProviderDef.id]: res.models!,
        }))
      }
      if (res.ok) {
        const chosenModel =
          cfg.modelId ||
          activeProviderDef.suggestedModels[0]?.id ||
          res.models?.[0]?.id ||
          ''
        if (chosenModel) {
          activateModel(activeProviderDef.id, chosenModel)
        }
        setStatusMsg({ ok: true, text: res.message })
      } else {
        setStatusMsg({ ok: false, text: res.message })
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not save or verify API key.',
      })
    } finally {
      setConnecting(false)
    }
  }

  const handleTestSavedKey = async () => {
    if (!activeProviderDef) return
    setConnecting(true)
    setStatusMsg(null)
    try {
      const storedKey = await getKey(activeProviderDef.id, passphrase || undefined)
      if (!storedKey) {
        setStatusMsg({ ok: false, text: 'Enter and save your API key first.' })
        return
      }
      const adapter = getAdapter(activeProviderDef.adapter)
      const cfg = settings.providers[activeProviderDef.id] ?? {
        providerId: activeProviderDef.id,
        enabled: true,
      }
      const res = await adapter.testConnection(cfg, storedKey, new AbortController().signal)
      if (res.models && res.models.length > 0) {
        setLiveModelsByProvider((prev) => ({
          ...prev,
          [activeProviderDef.id]: res.models!,
        }))
      }
      if (res.ok) {
        const chosenModel =
          cfg.modelId ||
          activeProviderDef.suggestedModels[0]?.id ||
          res.models?.[0]?.id ||
          ''
        if (chosenModel) {
          activateModel(activeProviderDef.id, chosenModel)
        }
      }
      setStatusMsg({ ok: res.ok, text: res.message })
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Connection test failed.',
      })
    } finally {
      setConnecting(false)
    }
  }

  const handleRemoveKey = async () => {
    if (!activeProviderDef) return
    await deleteKey(activeProviderDef.id)
    setStatusMsg(null)
    setLiveModelsByProvider((prev) => {
      const copy = { ...prev }
      delete copy[activeProviderDef.id]
      return copy
    })
    if (settings.models.default?.providerId === activeProviderDef.id) {
      patchSettings({ models: { ...settings.models, default: undefined } })
    }
    await refreshKeyStates(activeProviderDef.id)
  }

  // Fallback dropdown options (None + configured/local models)
  const fallbackOptions: SelectOption[] = [
    { value: '', label: 'None (no fallback)' },
    ...PROVIDER_CATALOG.flatMap((p) => {
      if (p.id !== 'webllm' && !keyMap[p.id]) return []
      return p.suggestedModels.map((m) => ({
        value: `${p.id}::${m.id}`,
        label: `${p.displayName} · ${m.label}`,
      }))
    }),
  ]

  const activeSummary = (() => {
    if (!settings.models.default) return 'Active: Passage search only'
    const def = getProviderDefinition(settings.models.default.providerId)
    const model =
      def?.suggestedModels.find((m) => m.id === settings.models.default?.modelId)?.label ||
      settings.models.default.modelId
    return `Active: ${def?.displayName ?? settings.models.default.providerId} · ${model}`
  })()

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI settings"
      className={`fixed inset-0 sm:inset-auto sm:top-16 sm:right-4 z-50 w-full sm:w-[410px] sm:max-h-[85vh] flex flex-col sm:rounded-2xl border overflow-hidden ${s.panel}`}
    >
      {/* Header */}
      <div className={`flex items-center justify-between px-4 py-3 border-b shrink-0 ${s.border}`}>
        <h2 className="text-[14px] font-semibold tracking-[-0.015em]">AI settings</h2>
        <button
          type="button"
          onClick={onClose}
          className={`p-1.5 rounded-lg transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
          aria-label="Close AI settings"
        >
          <X size={15} />
        </button>
      </div>

      {/* Tabs */}
      <div className={`px-4 py-2 border-b shrink-0 ${s.border}`}>
        <div className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${s.card}`}>
          {(
            [
              { id: 'setup', label: 'Setup' },
              { id: 'advanced', label: 'Advanced' },
              { id: 'storage', label: 'Storage' },
            ] as Array<{ id: SettingsTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id)
                setConfirmWipe(false)
              }}
              className={`h-7 rounded-lg text-[12px] font-medium transition-colors ${
                tab === t.id ? s.pillSelected : `${s.muted} hover:text-current`
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 text-[12.5px]">
        {tab === 'setup' && (
          <div className="space-y-4">
            {/* Step 1: Choose Provider */}
            <SelectDropdown
              label="AI Provider"
              value={selectedProviderId}
              options={providerOptions}
              onChange={handleProviderChange}
            />

            {/* Step 2: Only what's needed for that chosen provider */}
            {selectedProviderId === 'search-only' && (
              <p className={`text-[12px] leading-relaxed px-3 py-2.5 rounded-xl border ${s.card} ${s.muted}`}>
                Searches your book locally and finds exact matching quotes without sending anything or downloading an AI model.
              </p>
            )}

            {selectedProviderId === 'webllm' && (
              <div className="space-y-3">
                <SelectDropdown
                  label="Model"
                  value={selectedModelForCurrentProvider}
                  options={currentProviderModels}
                  onChange={(modelId) => activateModel('webllm', modelId)}
                />
                <p className={`text-[11.5px] ${webGpuOk ? s.muted : 'text-amber-600 dark:text-amber-400'}`}>
                  {webGpuOk
                    ? 'Runs privately in your browser using WebGPU.'
                    : 'WebGPU is unavailable in this browser. Pick a cloud provider or Passage search.'}
                </p>
              </div>
            )}

            {activeProviderDef && selectedProviderId !== 'webllm' && (
              <div className={`space-y-3.5 pt-2 border-t ${s.border}`}>
                {/* API Key control */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className={`text-[12px] font-medium ${s.muted}`}>API Key</label>
                    {activeProviderDef.keyUrl && (
                      <a
                        href={activeProviderDef.keyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 text-[11px] underline underline-offset-2 ${s.muted} hover:text-current`}
                      >
                        <span>Get key</span>
                        <ExternalLink size={10} />
                      </a>
                    )}
                  </div>

                  {activeProviderDef.auth.includes('oauth-pkce') && !keyMeta.hasKey && (
                    <button
                      type="button"
                      onClick={() =>
                        void startOpenRouterConnect(
                          keyMode === 'passphrase' ? 'session' : keyMode,
                        )
                      }
                      className={`w-full h-9 rounded-xl text-[12px] font-medium transition-transform active:scale-[0.98] ${s.pillIdle}`}
                    >
                      Connect with OpenRouter (OAuth)
                    </button>
                  )}

                  {keyMeta.hasKey ? (
                    <div
                      className={`h-9 px-3 rounded-xl border flex items-center justify-between gap-2 ${s.card}`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-emerald-600 dark:text-emerald-400">
                        <KeyRound size={12} />
                        <span>
                          Connected ·•••{keyMeta.last4}
                          {keyMeta.locked ? ' (locked)' : ''}
                        </span>
                      </span>
                      <div className="flex items-center gap-2 text-[11.5px]">
                        <button
                          type="button"
                          onClick={() => void handleTestSavedKey()}
                          disabled={connecting}
                          className={`inline-flex items-center gap-1 ${s.muted} hover:text-current`}
                        >
                          {connecting && <Loader2 size={11} className="animate-spin" />}
                          <span>Test</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveKey()}
                          className="text-rose-500 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        void handleConnectAndSaveKey()
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="password"
                        value={keyInput}
                        onChange={(e) => setKeyInput(e.target.value)}
                        placeholder={`Paste ${activeProviderDef.displayName} API key…`}
                        autoComplete="off"
                        className={`flex-1 h-9 px-3 rounded-xl border text-[16px] sm:text-[12.5px] bg-transparent focus:outline-none ${s.inputShell}`}
                      />
                      <button
                        type="submit"
                        disabled={connecting || !keyInput.trim()}
                        className={`h-9 px-3.5 rounded-xl text-[12px] font-medium inline-flex items-center gap-1.5 disabled:opacity-35 transition-transform active:scale-[0.97] ${s.primaryBtn}`}
                      >
                        {connecting && <Loader2 size={12} className="animate-spin" />}
                        <span>Connect</span>
                      </button>
                    </form>
                  )}

                  {statusMsg && (
                    <p
                      className={`text-[11.5px] leading-snug ${
                        statusMsg.ok
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-500'
                      }`}
                    >
                      {statusMsg.text}
                    </p>
                  )}
                </div>

                {/* Model selector dropdown (only for this provider) */}
                {currentProviderModels.length > 0 && (
                  <SelectDropdown
                    label="Model"
                    headerAction={
                      activeProviderDef.capabilities.listModels && keyMeta.hasKey ? (
                        <button
                          type="button"
                          onClick={() => void fetchLiveModels(activeProviderDef.id)}
                          disabled={loadingModels}
                          className={`inline-flex items-center gap-1 text-[11px] ${s.muted} hover:text-current`}
                        >
                          <RefreshCw
                            size={11}
                            className={loadingModels ? 'animate-spin' : ''}
                          />
                          <span>Refresh</span>
                        </button>
                      ) : undefined
                    }
                    value={selectedModelForCurrentProvider}
                    options={currentProviderModels}
                    onChange={(modelId) => activateModel(activeProviderDef.id, modelId)}
                  />
                )}

                <p className={`text-[11px] leading-relaxed ${s.faint}`}>
                  {activeProviderDef.privacyNote}
                </p>
              </div>
            )}

            {/* Step 3: Default Answer Length Dropdown */}
            <div className={`pt-2 border-t ${s.border}`}>
              <SelectDropdown
                label="Answer Length"
                value={settings.answerLength}
                options={[
                  { value: 'short', label: 'Short & direct', description: '1–4 crisp sentences' },
                  { value: 'medium', label: 'Balanced (Default)', description: 'Clear overview with citations' },
                  { value: 'long', label: 'Detailed', description: 'Thorough multi-paragraph explanations' },
                ]}
                onChange={(val) =>
                  patchSettings({ answerLength: val as AiSettingsV1['answerLength'] })
                }
              />
            </div>
          </div>
        )}

        {tab === 'advanced' && (
          <div className="space-y-4">
            <SelectDropdown
              label="Privacy Mode"
              value={settings.onDeviceOnly ? 'local' : 'cloud-allowed'}
              options={[
                {
                  value: 'cloud-allowed',
                  label: 'Allow active cloud provider',
                  description: 'Sends only your question and matching excerpts after consent',
                },
                {
                  value: 'local',
                  label: 'Keep everything on this device',
                  description: 'Blocks all cloud requests; allows local AI & passage search only',
                },
              ]}
              onChange={(v) => patchSettings({ onDeviceOnly: v === 'local' })}
            />

            <SelectDropdown
              label="Sending Excerpts Confirmation"
              value={settings.previewBeforeSend ? 'always' : 'once'}
              options={[
                { value: 'once', label: 'Confirm once when connecting' },
                { value: 'always', label: 'Preview passages before every request' },
              ]}
              onChange={(v) => patchSettings({ previewBeforeSend: v === 'always' })}
            />

            <SelectDropdown
              label="Fallback AI Model"
              value={
                settings.models.fallback
                  ? `${settings.models.fallback.providerId}::${settings.models.fallback.modelId}`
                  : ''
              }
              options={fallbackOptions}
              onChange={(val) => {
                if (!val) {
                  patchSettings({ models: { ...settings.models, fallback: undefined } })
                  return
                }
                const [providerId, modelId] = val.split('::')
                patchSettings({
                  models: { ...settings.models, fallback: { providerId, modelId } },
                })
              }}
            />

            <div className="space-y-2">
              <SelectDropdown
                label="API Key Storage"
                value={keyMode}
                options={[
                  { value: 'device', label: 'Remember on this device' },
                  { value: 'session', label: 'Current browser tab session only' },
                  { value: 'memory', label: 'Memory only (clears on refresh)' },
                  { value: 'passphrase', label: 'Encrypted with passphrase' },
                ]}
                onChange={(mode) => {
                  if (mode === 'passphrase') {
                    patchSettings({ keyStorage: 'device', passphraseProtected: true })
                  } else {
                    patchSettings({
                      keyStorage: mode as AiSettingsV1['keyStorage'],
                      passphraseProtected: false,
                    })
                  }
                }}
              />

              {keyMode === 'passphrase' && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-1.5">
                    <Lock size={12} className={`shrink-0 ${s.faint}`} />
                    <input
                      type="password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      placeholder="Enter vault passphrase…"
                      className={`flex-1 h-8 px-2.5 rounded-lg border text-[16px] sm:text-[12px] bg-transparent focus:outline-none ${s.inputShell}`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void unlockAllWithPassphrase(passphrase)
                          .then((n) => setUnlockMsg(`Unlocked ${n} key(s).`))
                          .catch(() => setUnlockMsg('Wrong passphrase.'))
                      }}
                      className={`h-8 px-3 rounded-lg text-[11.5px] font-medium ${s.primaryBtn}`}
                    >
                      Unlock
                    </button>
                  </div>
                  {unlockMsg && <p className={`text-[11px] ${s.muted}`}>{unlockMsg}</p>}
                </div>
              )}
            </div>

            <SelectDropdown
              label="Local Book Search Model"
              value={settings.embeddingPreset}
              options={[
                { value: 'standard', label: 'English (~23 MB, fastest)' },
                { value: 'multilingual', label: 'Multilingual (~120 MB)' },
              ]}
              onChange={(val) =>
                patchSettings({ embeddingPreset: val as AiSettingsV1['embeddingPreset'] })
              }
            />

            <div className={`border-t pt-3 divide-y divide-current/[0.06] ${s.border}`}>
              <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
                <span>Prepare newly imported books automatically</span>
                <input
                  type="checkbox"
                  checked={settings.autoPrepare}
                  onChange={(e) => patchSettings({ autoPrepare: e.target.checked })}
                />
              </label>

              <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
                <span>Use WebGPU acceleration when available</span>
                <input
                  type="checkbox"
                  checked={settings.useGpu}
                  onChange={(e) => patchSettings({ useGpu: e.target.checked })}
                />
              </label>

              <div className="py-2 space-y-2">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div>Scanned PDF text recognition (OCR)</div>
                    <div className={`text-[11px] ${s.faint}`}>
                      Downloads ~3 MB per language on first scan
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.ocr.enabled}
                    onChange={(e) =>
                      patchSettings({
                        ocr: { ...settings.ocr, enabled: e.target.checked },
                      })
                    }
                  />
                </label>

                {settings.ocr.enabled && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {OCR_LANGUAGES.map((lang) => {
                      const selected = settings.ocr.languages.includes(lang.code)
                      const size = langSizes[lang.code]
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => {
                            const next = selected
                              ? settings.ocr.languages.filter((l) => l !== lang.code)
                              : [...settings.ocr.languages, lang.code]
                            patchSettings({
                              ocr: {
                                ...settings.ocr,
                                languages: next.length > 0 ? next : ['eng'],
                              },
                            })
                            if (!selected && langSizes[lang.code] === undefined) {
                              void fetchLanguageSizeBytes(lang.code).then((bytes) =>
                                setLangSizes((prev) => ({
                                  ...prev,
                                  [lang.code]: bytes,
                                })),
                              )
                            }
                          }}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium ${
                            selected ? s.pillSelected : s.pillIdle
                          }`}
                        >
                          {lang.label}
                          {size ? ` (${(size / (1024 * 1024)).toFixed(1)} MB)` : ''}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'storage' && (
          <div className="space-y-4">
            <div className={`rounded-xl border p-3.5 space-y-2 ${s.card}`}>
              <div className="flex items-center justify-between text-[12px]">
                <span className={s.muted}>Browser storage used</span>
                <span className="font-mono tabular-nums">
                  {storageInfo.usage !== undefined ? formatBytes(storageInfo.usage) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className={s.muted}>Persistence</span>
                <span>{storageInfo.persisted ? 'Granted' : 'Best-effort'}</span>
              </div>
              {!storageInfo.persisted &&
                typeof navigator !== 'undefined' &&
                navigator.storage?.persist && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.storage.persist().then(() => refreshStorage())
                    }}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
                  >
                    Keep storage persistent
                  </button>
                )}
            </div>

            <div className="space-y-1.5">
              <div className={`text-[12px] font-medium ${s.muted}`}>
                Prepared books ({docs.length})
              </div>
              {docs.length === 0 ? (
                <p className={`text-[12px] py-2 ${s.faint}`}>No books prepared yet.</p>
              ) : (
                <div className={`divide-y divide-current/[0.06] border-t ${s.border}`}>
                  {docs.map((d) => (
                    <div
                      key={d.documentId}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium truncate">{d.title}</div>
                        <div className={`text-[11px] tabular-nums ${s.faint}`}>
                          {d.status} · {d.chunkCount} passages · {formatBytes(d.byteSize || 0)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            void ingestController
                              .cancel(d.documentId)
                              .then(() => ingestController.prepare(d.documentId))
                              .then(() => refreshStorage())
                          }}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
                        >
                          Rebuild
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void clearRagData(d.documentId).then(() => refreshStorage())
                          }}
                          className={`p-1.5 rounded-lg ${s.faint} hover:text-rose-500`}
                          aria-label={`Remove index for ${d.title}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`border-t pt-3 flex items-center justify-between gap-3 ${s.border}`}>
              <div>
                <div className="text-[12.5px] font-medium">Conversations</div>
                <div className={`text-[11px] tabular-nums ${s.faint}`}>
                  {chatCounts.threads} chats · {chatCounts.messages} messages
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void deleteAllChats().then(() => refreshStorage())
                }}
                className={`h-7 px-2.5 rounded-lg text-[11.5px] text-rose-500 ${s.pillIdle}`}
              >
                Clear chats
              </button>
            </div>

            <div className={`border-t pt-3 ${s.border}`}>
              {!confirmWipe ? (
                <button
                  type="button"
                  onClick={() => setConfirmWipe(true)}
                  className="w-full h-9 rounded-xl border border-rose-500/25 text-rose-500 text-[12px] font-medium hover:bg-rose-500/[0.06] transition-colors"
                >
                  Delete all AI data…
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void Promise.all([
                        forgetAllKeys(),
                        deleteAllChats(),
                        ...docs.map((d) => clearRagData(d.documentId)),
                      ]).then(() => {
                        setConfirmWipe(false)
                        return refreshStorage()
                      })
                    }}
                    className="flex-1 h-9 rounded-xl bg-rose-600 text-white text-[12px] font-medium hover:bg-rose-700"
                  >
                    Confirm delete keys, chats &amp; indexes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmWipe(false)}
                    className={`h-9 px-3 rounded-xl text-[12px] ${s.pillIdle}`}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer summary + Done */}
      <div className={`px-4 py-2.5 border-t flex items-center justify-between gap-2 shrink-0 ${s.border}`}>
        <span className={`text-[11.5px] truncate ${s.muted}`}>{activeSummary}</span>
        <button
          type="button"
          onClick={onClose}
          className={`h-8 px-4 rounded-xl text-[12px] font-medium shrink-0 transition-transform active:scale-[0.97] ${s.primaryBtn}`}
        >
          Done
        </button>
      </div>
    </div>
  )
}
