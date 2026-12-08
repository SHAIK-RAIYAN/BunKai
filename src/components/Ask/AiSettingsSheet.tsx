import { Lock, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import {
  OCR_LANGUAGES,
  fetchLanguageSizeBytes,
} from '../../rag/ocr/ocrService'
import { countChats, deleteAllChats } from '../../rag/chat/chatStore'
import { clearRagData, getAllRagDocs } from '../../rag/db/ragDb'
import { ingestController } from '../../rag/ingest/ingestController'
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

type SettingsTab = 'models' | 'providers' | 'indexing' | 'privacy' | 'storage'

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

  const [tab, setTab] = useState<SettingsTab>('models')
  const [settings, setSettings] = useState<AiSettingsV1>(() => loadAiSettings())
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
      aria-label="AI and Model settings"
      className={`fixed inset-0 sm:inset-auto sm:top-16 sm:right-4 z-50 w-full sm:w-[420px] sm:max-h-[85vh] flex flex-col sm:rounded-2xl border backdrop-blur-xl overflow-hidden ${s.panel}`}
    >
      {/* Header */}
      <div className={`flex items-center justify-between px-4 py-3 border-b ${s.strip}`}>
        <h2 className="text-sm font-semibold tracking-tight">AI &amp; Models</h2>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded opacity-60 hover:opacity-100"
          aria-label="Close AI settings"
        >
          <X size={15} />
        </button>
      </div>

      {/* Tabs */}
      <div className={`px-3 py-2 border-b flex items-center gap-1 overflow-x-auto ${s.strip}`}>
        {(['models', 'providers', 'indexing', 'privacy', 'storage'] as SettingsTab[]).map(
          (t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium capitalize shrink-0 transition-colors ${
                tab === t ? s.pillSelected : s.pillIdle
              }`}
            >
              {t}
            </button>
          ),
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {tab === 'models' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium opacity-80">
                Default answer model
              </label>
              <select
                value={
                  settings.models.default
                    ? `${settings.models.default.providerId}::${settings.models.default.modelId}`
                    : ''
                }
                onChange={(e) => {
                  const [providerId, modelId] = e.target.value.split('::')
                  if (providerId && modelId) {
                    patchSettings({
                      models: { ...settings.models, default: { providerId, modelId } },
                    })
                  }
                }}
                className={`w-full px-2.5 py-2 rounded-xl border text-xs bg-transparent ${s.inputShell}`}
              >
                <option value="" className="text-zinc-900">
                  Auto / Passage search only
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
              <label className="text-[11px] font-medium opacity-80">
                Fallback model (optional)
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
                className={`w-full px-2.5 py-2 rounded-xl border text-xs bg-transparent ${s.inputShell}`}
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
              <p className="text-[11px] opacity-55">
                Used when the main model is rate-limited or offline.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium opacity-80">
                Default answer length
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['short', 'medium', 'long'] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => patchSettings({ answerLength: len })}
                    className={`py-1.5 rounded-lg text-[11px] font-medium capitalize ${
                      settings.answerLength === len ? s.pillSelected : s.pillIdle
                    }`}
                  >
                    {len}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'providers' && (
          <div className="space-y-3">
            <div className={`rounded-xl border p-3 space-y-2 ${s.card}`}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium">API key storage mode</span>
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
                  className={`px-2 py-1 rounded-lg border text-[11px] bg-transparent ${s.inputShell}`}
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
              </div>

              {keyMode === 'passphrase' && (
                <div className="flex items-center gap-1.5">
                  <Lock size={12} className="opacity-60 shrink-0" />
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Enter vault passphrase…"
                    className={`flex-1 px-2 py-1 rounded-lg border text-[11px] bg-transparent ${s.inputShell}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void unlockAllWithPassphrase(passphrase)
                        .then((n) => setUnlockMsg(`Unlocked ${n} key(s).`))
                        .catch(() => setUnlockMsg('Wrong passphrase.'))
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${s.primaryBtn}`}
                  >
                    Unlock
                  </button>
                </div>
              )}
              {unlockMsg && <p className="text-[10px] opacity-75">{unlockMsg}</p>}
            </div>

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
        )}

        {tab === 'indexing' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium opacity-80">
                Search embedding model
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'standard', label: 'Standard (English · ~23 MB)' },
                    { id: 'multilingual', label: 'Multilingual (~120 MB)' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => patchSettings({ embeddingPreset: preset.id })}
                    className={`p-2 rounded-xl border text-left text-[11px] ${
                      settings.embeddingPreset === preset.id ? s.pillSelected : s.pillIdle
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] opacity-55">
                Changing the embedding preset marks existing book indexes as outdated so
                they can be rebuilt.
              </p>
            </div>

            <label className={`flex items-center justify-between p-3 rounded-xl border ${s.card}`}>
              <span>Use WebGPU acceleration when available</span>
              <input
                type="checkbox"
                checked={settings.useGpu}
                onChange={(e) => patchSettings({ useGpu: e.target.checked })}
              />
            </label>

            <label className={`flex items-center justify-between p-3 rounded-xl border ${s.card}`}>
              <span>Auto-prepare newly imported books when idle</span>
              <input
                type="checkbox"
                checked={settings.autoPrepare}
                onChange={(e) => patchSettings({ autoPrepare: e.target.checked })}
              />
            </label>

            <div className={`rounded-xl border p-3 space-y-2.5 ${s.card}`}>
              <label className="flex items-center justify-between">
                <div>
                  <div className="font-medium">Scanned PDF OCR (opt-in)</div>
                  <div className="text-[10px] opacity-60">
                    Downloads language data (~3 MB per language) on first use.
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

              <div className="flex flex-wrap gap-1.5">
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
                            setLangSizes((prev) => ({ ...prev, [lang.code]: bytes })),
                          )
                        }
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-medium ${
                        selected ? s.pillSelected : s.pillIdle
                      }`}
                    >
                      {lang.label}
                      {size ? ` (${(size / (1024 * 1024)).toFixed(1)} MB)` : ''}
                    </button>
                  )
                })}
              </div>
              <p className="text-[10px] opacity-55 leading-snug">
                Handwriting, low-resolution scans (&lt;150 DPI), and complex tables/math are
                poorly recognized.
              </p>
            </div>
          </div>
        )}

        {tab === 'privacy' && (
          <div className="space-y-3">
            <label className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${s.card}`}>
              <div>
                <div className="font-medium">On-device only mode</div>
                <div className="text-[11px] opacity-60">
                  Block all cloud AI calls. Only local WebGPU &amp; passage search are allowed.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.onDeviceOnly}
                onChange={(e) => patchSettings({ onDeviceOnly: e.target.checked })}
              />
            </label>

            <label className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${s.card}`}>
              <div>
                <div className="font-medium">Preview context before sending</div>
                <div className="text-[11px] opacity-60">
                  Review matched excerpts before a cloud request is sent.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.previewBeforeSend}
                onChange={(e) => patchSettings({ previewBeforeSend: e.target.checked })}
              />
            </label>

            <div className={`rounded-xl border p-3 space-y-1.5 text-[11px] opacity-80 ${s.card}`}>
              <p>
                • Books, indexes, chat history, and encrypted keys stay in your browser&apos;s
                IndexedDB.
              </p>
              <p>
                • When using a cloud provider, only your question and a few short matching
                excerpts are sent directly to that provider.
              </p>
            </div>
          </div>
        )}

        {tab === 'storage' && (
          <div className="space-y-3">
            <div className={`rounded-xl border p-3 space-y-2 ${s.card}`}>
              <div className="flex items-center justify-between text-[11px]">
                <span className="opacity-70">Browser storage used</span>
                <span className="font-mono">
                  {storageInfo.usage !== undefined ? formatBytes(storageInfo.usage) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="opacity-70">Persistent storage</span>
                <span>{storageInfo.persisted ? 'Granted' : 'Best-effort'}</span>
              </div>
              {!storageInfo.persisted && typeof navigator !== 'undefined' && navigator.storage?.persist && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.storage.persist().then(() => refreshStorage())
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
                >
                  Request persistent storage
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider opacity-45">
                Prepared books ({docs.length})
              </div>
              {docs.map((d) => (
                <div
                  key={d.documentId}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${s.card}`}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{d.title}</div>
                    <div className="text-[10px] opacity-55 font-mono">
                      {d.status} · {d.chunkCount} chunks · {formatBytes(d.byteSize || 0)}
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
                      className={`px-2 py-1 rounded text-[10px] ${s.pillIdle}`}
                    >
                      Rebuild
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void clearRagData(d.documentId).then(() => refreshStorage())
                      }}
                      className="p-1 text-rose-500"
                      aria-label={`Delete index for ${d.title}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className={`rounded-xl border p-3 flex items-center justify-between ${s.card}`}>
              <div>
                <div className="font-medium">Conversations</div>
                <div className="text-[10px] opacity-55 font-mono">
                  {chatCounts.threads} threads · {chatCounts.messages} messages
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void deleteAllChats().then(() => refreshStorage())
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] text-rose-500 ${s.pillIdle}`}
              >
                Delete all chats
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                void Promise.all([
                  forgetAllKeys(),
                  deleteAllChats(),
                  ...docs.map((d) => clearRagData(d.documentId)),
                ]).then(() => refreshStorage())
              }}
              className="w-full py-2 rounded-xl border border-rose-500/30 text-rose-500 text-xs font-medium hover:bg-rose-500/10"
            >
              Delete all AI data
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
