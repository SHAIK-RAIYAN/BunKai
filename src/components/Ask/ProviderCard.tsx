import {
  Check,
  ChevronRight,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { startOpenRouterConnect } from '../../rag/providers/oauth/openrouterPkce'
import { getAdapter } from '../../rag/providers/registry'
import {
  deleteKey,
  getKey,
  getKeyMeta,
  setKey,
  type KeyStorageMode,
} from '../../rag/providers/secrets/keyStore'
import type { ProviderConfig } from '../../rag/providers/settings'
import type { ModelInfo, ProviderDefinition } from '../../rag/providers/types'
import { getAskSurfaceClasses } from './themeTokens'

interface ProviderCardProps {
  provider: ProviderDefinition
  config: ProviderConfig
  keyStorageMode: KeyStorageMode
  passphrase?: string
  defaultExpanded?: boolean
  onUpdateConfig: (patch: Partial<ProviderConfig>) => void
  onSelectDefaultModel: (providerId: string, modelId: string) => void
}

export function ProviderCard({
  provider,
  config,
  keyStorageMode,
  passphrase,
  defaultExpanded = false,
  onUpdateConfig,
  onSelectDefaultModel,
}: ProviderCardProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  const [expanded, setExpanded] = useState(defaultExpanded)
  const [keyInput, setKeyInput] = useState('')
  const [keyMeta, setKeyMeta] = useState<{
    hasKey: boolean
    last4?: string
    locked?: boolean
  }>({ hasKey: false })
  const [testing, setTesting] = useState(false)
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [models, setModels] = useState<ModelInfo[]>([])
  const [loadingModels, setLoadingModels] = useState(false)

  useEffect(() => {
    let active = true
    void getKeyMeta(provider.id).then((meta) => {
      if (active) setKeyMeta(meta)
    })
    return () => {
      active = false
    }
  }, [provider.id])

  const requiresKey = provider.auth.includes('api-key')

  const handleSaveKey = async () => {
    const trimmed = keyInput.trim()
    if (!trimmed) return
    try {
      await setKey(provider.id, trimmed, keyStorageMode, passphrase)
      setKeyInput('')
      const meta = await getKeyMeta(provider.id)
      setKeyMeta(meta)
      onUpdateConfig({ enabled: true })
      setTestMsg({ ok: true, text: 'Key saved locally on this device.' })
    } catch (err) {
      setTestMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not save key.',
      })
    }
  }

  const handleRemoveKey = async () => {
    await deleteKey(provider.id)
    setKeyMeta({ hasKey: false })
    setTestMsg(null)
  }

  const handleTest = async () => {
    setTesting(true)
    setTestMsg(null)
    try {
      const apiKey = requiresKey ? await getKey(provider.id, passphrase) : null
      const adapter = getAdapter(provider.adapter)
      const res = await adapter.testConnection(
        config,
        apiKey,
        new AbortController().signal,
      )
      setTestMsg({ ok: res.ok, text: res.message })
      onUpdateConfig({
        lastTest: {
          ok: res.ok,
          at: Date.now(),
          message: res.message,
          modelCount: res.models?.length,
        },
      })
      if (res.models && res.models.length > 0) {
        setModels(res.models)
      }
    } catch (err) {
      setTestMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Connection test failed.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleRefreshModels = async () => {
    const adapter = getAdapter(provider.adapter)
    if (!adapter.listModels) return
    setLoadingModels(true)
    try {
      const apiKey = await getKey(provider.id, passphrase)
      const list = await adapter.listModels(
        config,
        apiKey,
        new AbortController().signal,
      )
      setModels(list)
    } catch (err) {
      setTestMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to load models.',
      })
    } finally {
      setLoadingModels(false)
    }
  }

  const statusText = keyMeta.hasKey
    ? `Connected${keyMeta.last4 ? ` ·•••${keyMeta.last4}` : ''}`
    : provider.freeTier === 'yes'
      ? 'Free tier available'
      : 'Not connected'

  return (
    <div className="py-1">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-xl text-left transition-colors ${s.rowHover}`}
      >
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium truncate">{provider.displayName}</div>
          <div
            className={`text-[11px] truncate ${
              keyMeta.hasKey
                ? 'text-emerald-600 dark:text-emerald-400'
                : s.faint
            }`}
          >
            {statusText}
          </div>
        </div>
        <ChevronRight
          size={14}
          className={`shrink-0 transition-transform duration-150 ${s.faint} ${
            expanded ? 'rotate-90' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className={`mx-2.5 mt-1 mb-2.5 pl-3 border-l space-y-3 ${s.border}`}>
          <div className="flex items-start justify-between gap-3">
            <p className={`text-[11.5px] leading-relaxed ${s.muted}`}>
              {provider.privacyNote}
            </p>
            {provider.keyUrl && (
              <a
                href={provider.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 text-[11px] underline underline-offset-2 shrink-0 ${s.muted} hover:text-current`}
              >
                <span>Get key</span>
                <ExternalLink size={10} />
              </a>
            )}
          </div>

          {provider.auth.includes('oauth-pkce') && (
            <button
              type="button"
              onClick={() =>
                void startOpenRouterConnect(
                  keyStorageMode === 'passphrase' ? 'session' : keyStorageMode,
                )
              }
              className={`h-8 px-3 rounded-lg text-[11.5px] font-medium transition-transform active:scale-[0.97] ${s.primaryBtn}`}
            >
              Connect with OpenRouter
            </button>
          )}

          {requiresKey && (
            <div className="space-y-2">
              {keyMeta.hasKey ? (
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className={`inline-flex items-center gap-1.5 ${s.muted}`}>
                    <KeyRound size={12} />
                    <span>
                      Key saved ·•••{keyMeta.last4}
                      {keyMeta.locked ? ' (locked)' : ''}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveKey()}
                    className="inline-flex items-center gap-1 text-[11.5px] text-rose-500 hover:underline"
                  >
                    <Trash2 size={11} />
                    <span>Remove</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="password"
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    placeholder={`Paste ${provider.displayName} API key…`}
                    autoComplete="off"
                    className={`flex-1 h-8 px-2.5 rounded-lg border text-[16px] sm:text-[12px] bg-transparent focus:outline-none ${s.inputShell}`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveKey()}
                    disabled={!keyInput.trim()}
                    className={`h-8 px-3 rounded-lg text-[11.5px] font-medium disabled:opacity-35 transition-transform active:scale-[0.96] ${s.primaryBtn}`}
                  >
                    Save
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
            >
              {testing && <Loader2 size={11} className="animate-spin" />}
              <span>Test connection</span>
            </button>

            {provider.capabilities.listModels && keyMeta.hasKey && (
              <button
                type="button"
                onClick={() => void handleRefreshModels()}
                disabled={loadingModels}
                className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
              >
                <RefreshCw size={11} className={loadingModels ? 'animate-spin' : ''} />
                <span>Refresh models</span>
              </button>
            )}

            {provider.suggestedModels[0] && (
              <button
                type="button"
                onClick={() =>
                  onSelectDefaultModel(
                    provider.id,
                    config.modelId || provider.suggestedModels[0].id,
                  )
                }
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
              >
                <Check size={11} />
                <span>Set as default</span>
              </button>
            )}
          </div>

          {models.length > 0 && (
            <select
              value={config.modelId || models[0].id}
              onChange={(e) => {
                onUpdateConfig({ modelId: e.target.value })
                onSelectDefaultModel(provider.id, e.target.value)
              }}
              className={`w-full h-8 px-2.5 rounded-lg border text-[12px] bg-transparent ${s.inputShell}`}
            >
              {models.slice(0, 60).map((m) => (
                <option key={m.id} value={m.id} className="text-zinc-900">
                  {m.label} {m.free ? '(Free)' : ''}
                </option>
              ))}
            </select>
          )}

          {testMsg && (
            <p
              className={`text-[11.5px] ${
                testMsg.ok
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-500'
              }`}
            >
              {testMsg.text}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
