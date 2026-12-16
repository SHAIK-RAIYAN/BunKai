import { ChevronRight, Lock, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { countChats, deleteAllChats } from '../../rag/chat/chatStore'
import { clearRagData, getAllRagDocs } from '../../rag/db/ragDb'
import { ingestController } from '../../rag/ingest/ingestController'
import {
  OCR_LANGUAGES,
  fetchLanguageSizeBytes,
} from '../../rag/ocr/ocrService'
import { PROVIDER_CATALOG } from '../../rag/providers/catalog'
import {
  forgetAllKeys,
  unlockAllWithPassphrase,
  type KeyStorageMode,
} from '../../rag/providers/secrets/keyStore'
import {
  loadAiSettings,
  updateAiSettings,
  type AiSettingsV1,
  type ProviderConfig,
} from '../../rag/providers/settings'
import type { RagDocRecord } from '../../rag/types'
import { ProviderCard } from './ProviderCard'
import { getAskSurfaceClasses } from './themeTokens'

type SettingsTab = 'general' | 'providers' | 'data'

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

  const [tab, setTab] = useState<SettingsTab>('general')
  const [settings, setSettings] = useState<AiSettingsV1>(() => loadAiSettings())
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showKeySecurity, setShowKeySecurity] = useState(false)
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

  const refreshStorage = async () => {
    const [allDocs, chats] = await Promise.all([getAllRagDocs(), countChats()])
    setDocs(allDocs)
    setChatCounts(chats)
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate()
      const persisted = navigator.storage.persisted
        ? await navigator.storage.persisted()
        : undefined
      setStorageInfo({ usage: est.usage, quota: est.quota, persisted })
    }
  }

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen || tab !== 'data') return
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

  if (!isOpen) return null

  const patchSettings = (patch: Partial<Omit<AiSettingsV1, 'version'>>) => {
    const next = updateAiSettings(patch)
    setSettings(next)
    onSettingsChanged?.(next)
  }

  const updateProviderCfg = (providerId: string, patch: Partial<ProviderConfig>) => {
    const prev = settings.providers[providerId] ?? { providerId, enabled: true }
    patchSettings({
      providers: {
        ...settings.providers,
        [providerId]: { ...prev, ...patch },
      },
    })
  }

  const keyMode: KeyStorageMode = settings.passphraseProtected
    ? 'passphrase'
    : settings.keyStorage

  const keyModeLabel =
    keyMode === 'passphrase'
      ? 'Encrypted with passphrase'
      : keyMode === 'session'
        ? 'This session only'
        : keyMode === 'memory'
          ? 'Memory only'
          : 'Saved on this device'

  const modelOptions = PROVIDER_CATALOG.flatMap((p) =>
    p.suggestedModels.map((m) => ({
      providerId: p.id,
      modelId: m.id,
      label: `${p.displayName} · ${m.label}`,
    })),
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI settings"
      className={`fixed inset-0 sm:inset-auto sm:top-16 sm:right-4 z-50 w-full sm:w-[410px] sm:max-h-[84vh] flex flex-col sm:rounded-2xl border overflow-hidden ${s.panel}`}
    >
      {/* Header */}
      <div className={`flex items-center justify-between px-4 py-3 border-b ${s.border}`}>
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

      {/* Segmented tabs */}
      <div className={`px-4 py-2 border-b ${s.border}`}>
        <div className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${s.card}`}>
          {(
            [
              { id: 'general', label: 'General' },
              { id: 'providers', label: 'Providers' },
              { id: 'data', label: 'Data' },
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
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 text-[12.5px]">
        {tab === 'general' && (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <label className={`block text-[12px] font-medium ${s.muted}`}>
                Default assistant
              </label>
              <select
                value={
                  settings.models.default
                    ? `${settings.models.default.providerId}::${settings.models.default.modelId}`
                    : ''
                }
                onChange={(e) => {
                  const val = e.target.value
                  if (!val) {
                    patchSettings({
                      models: { ...settings.models, default: undefined },
                    })
                    return
                  }
                  const [providerId, modelId] = val.split('::')
                  if (providerId && modelId) {
                    patchSettings({
                      models: { ...settings.models, default: { providerId, modelId } },
                    })
                  }
                }}
                className={`w-full h-9 px-3 rounded-xl border text-[12.5px] bg-transparent ${s.inputShell}`}
              >
                <option value="" className="text-zinc-900">
                  Passage search only (no AI model)
                </option>
                {modelOptions.map((opt) => (
                  <option
                    key={`${opt.providerId}::${opt.modelId}`}
                    value={`${opt.providerId}::${opt.modelId}`}
                    className="text-zinc-900"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-[12px] font-medium ${s.muted}`}>
                Default answer length
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['short', 'medium', 'long'] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => patchSettings({ answerLength: len })}
                    className={`h-8 rounded-lg text-[12px] font-medium capitalize transition-colors ${
                      settings.answerLength === len ? s.pillSelected : s.pillIdle
                    }`}
                  >
                    {len}
                  </button>
                ))}
              </div>
            </div>

            <div className={`border-t pt-3 divide-y divide-current/[0.06] ${s.border}`}>
              <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium">Keep everything on device</div>
                  <div className={`text-[11px] leading-snug ${s.faint}`}>
                    Never send excerpts to cloud providers.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.onDeviceOnly}
                  onChange={(e) => patchSettings({ onDeviceOnly: e.target.checked })}
                  className="shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium">Confirm before sending excerpts</div>
                  <div className={`text-[11px] leading-snug ${s.faint}`}>
                    Preview which passages leave your browser.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.previewBeforeSend}
                  onChange={(e) => patchSettings({ previewBeforeSend: e.target.checked })}
                  className="shrink-0"
                />
              </label>
            </div>

            {/* Progressive disclosure: Advanced indexing & OCR */}
            <div className={`border-t pt-2 ${s.border}`}>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
                className={`w-full flex items-center justify-between py-2 text-[12px] font-medium ${s.muted} hover:text-current transition-colors`}
              >
                <span>Advanced indexing, OCR &amp; fallback</span>
                <ChevronRight
                  size={14}
                  className={`transition-transform duration-150 ${
                    showAdvanced ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {showAdvanced && (
                <div className="pt-2 space-y-4">
                  <div className="space-y-1.5">
                    <label className={`block text-[11.5px] font-medium ${s.muted}`}>
                      Fallback model (if primary is busy or offline)
                    </label>
                    <select
                      value={
                        settings.models.fallback
                          ? `${settings.models.fallback.providerId}::${settings.models.fallback.modelId}`
                          : ''
                      }
                      onChange={(e) => {
                        const val = e.target.value
                        if (!val) {
                          patchSettings({
                            models: { ...settings.models, fallback: undefined },
                          })
                          return
                        }
                        const [providerId, modelId] = val.split('::')
                        patchSettings({
                          models: { ...settings.models, fallback: { providerId, modelId } },
                        })
                      }}
                      className={`w-full h-8 px-2.5 rounded-lg border text-[12px] bg-transparent ${s.inputShell}`}
                    >
                      <option value="" className="text-zinc-900">
                        None
                      </option>
                      {modelOptions.map((opt) => (
                        <option
                          key={`${opt.providerId}::${opt.modelId}`}
                          value={`${opt.providerId}::${opt.modelId}`}
                          className="text-zinc-900"
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className={`block text-[11.5px] font-medium ${s.muted}`}>
                      Reading search language model
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'standard', label: 'English (~23 MB)' },
                          { id: 'multilingual', label: 'Multilingual (~120 MB)' },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => patchSettings({ embeddingPreset: preset.id })}
                          className={`px-2.5 py-2 rounded-lg text-left text-[11.5px] font-medium transition-colors ${
                            settings.embeddingPreset === preset.id
                              ? s.pillSelected
                              : s.pillIdle
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span>Use WebGPU acceleration when available</span>
                      <input
                        type="checkbox"
                        checked={settings.useGpu}
                        onChange={(e) => patchSettings({ useGpu: e.target.checked })}
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span>Prepare newly imported books automatically</span>
                      <input
                        type="checkbox"
                        checked={settings.autoPrepare}
                        onChange={(e) => patchSettings({ autoPrepare: e.target.checked })}
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <div>
                        <div>Scanned PDF text recognition (OCR)</div>
                        <div className={`text-[11px] ${s.faint}`}>
                          Downloads language pack (~3 MB) on first use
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
                      <div className="pt-1 flex flex-wrap gap-1.5">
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
              )}
            </div>
          </div>
        )}

        {tab === 'providers' && (
          <div className="space-y-3">
            <p className={`text-[12px] leading-relaxed ${s.muted}`}>
              Keys stay in your browser and connect directly to the provider you pick.
            </p>

            {/* Progressive key-storage policy */}
            <div className={`rounded-xl border px-3 py-2 ${s.card}`}>
              <button
                type="button"
                onClick={() => setShowKeySecurity((v) => !v)}
                aria-expanded={showKeySecurity}
                className="w-full flex items-center justify-between text-left"
              >
                <div>
                  <div className="text-[12px] font-medium">API key storage</div>
                  <div className={`text-[11px] ${s.faint}`}>{keyModeLabel}</div>
                </div>
                <ChevronRight
                  size={14}
                  className={`transition-transform duration-150 ${s.faint} ${
                    showKeySecurity ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {showKeySecurity && (
                <div className={`mt-2.5 pt-2.5 border-t space-y-2 ${s.border}`}>
                  <select
                    value={keyMode}
                    onChange={(e) => {
                      const mode = e.target.value as KeyStorageMode
                      if (mode === 'passphrase') {
                        patchSettings({ keyStorage: 'device', passphraseProtected: true })
                      } else {
                        patchSettings({ keyStorage: mode, passphraseProtected: false })
                      }
                    }}
                    className={`w-full h-8 px-2.5 rounded-lg border text-[12px] bg-transparent ${s.inputShell}`}
                  >
                    <option value="device" className="text-zinc-900">
                      Remember on this device
                    </option>
                    <option value="session" className="text-zinc-900">
                      This tab session only
                    </option>
                    <option value="memory" className="text-zinc-900">
                      Memory only (clears on reload)
                    </option>
                    <option value="passphrase" className="text-zinc-900">
                      Encrypted with passphrase
                    </option>
                  </select>

                  {keyMode === 'passphrase' && (
                    <div className="flex items-center gap-1.5">
                      <Lock size={12} className={`shrink-0 ${s.faint}`} />
                      <input
                        type="password"
                        value={passphrase}
                        onChange={(e) => setPassphrase(e.target.value)}
                        placeholder="Enter vault passphrase…"
                        className={`flex-1 h-8 px-2.5 rounded-lg border text-[16px] sm:text-[12px] bg-transparent ${s.inputShell}`}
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
                  )}
                  {unlockMsg && <p className={`text-[11px] ${s.muted}`}>{unlockMsg}</p>}
                </div>
              )}
            </div>

            <div className="divide-y divide-current/[0.06]">
              {PROVIDER_CATALOG.filter((p) => p.id !== 'webllm').map((p) => (
                <ProviderCard
                  key={p.id}
                  provider={p}
                  config={settings.providers[p.id] ?? { providerId: p.id, enabled: false }}
                  keyStorageMode={keyMode}
                  passphrase={passphrase || undefined}
                  onUpdateConfig={(patch) => updateProviderCfg(p.id, patch)}
                  onSelectDefaultModel={(pid, mid) =>
                    patchSettings({
                      models: { ...settings.models, default: { providerId: pid, modelId: mid } },
                    })
                  }
                />
              ))}
            </div>
          </div>
        )}

        {tab === 'data' && (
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
                <p className={`text-[12px] py-2 ${s.faint}`}>
                  No books prepared yet.
                </p>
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
                          {d.status} · {d.chunkCount} passages ·{' '}
                          {formatBytes(d.byteSize || 0)}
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
    </div>
  )
}
