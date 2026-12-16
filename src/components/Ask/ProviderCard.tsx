import { Check, ExternalLink, KeyRound, Loader2, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { getAdapter } from '../../rag/providers/registry'
import {
  deleteKey,
  getKey,
  getKeyMeta,
  setKey,
  type KeyStorageMode,
} from '../../rag/providers/secrets/keyStore'
import { startOpenRouterConnect } from '../../rag/providers/oauth/openrouterPkce'
import type { ProviderConfig } from '../../rag/providers/settings'
import type { ModelInfo, ProviderDefinition } from '../../rag/providers/types'
import { getAskSurfaceClasses } from './themeTokens'

interface ProviderCardProps {
  provider: ProviderDefinition
  config: ProviderConfig
  keyStorageMode: KeyStorageMode
  passphrase?: string
  onUpdateConfig: (patch: Partial<ProviderConfig>) => void
  onSelectDefaultModel: (providerId: string, modelId: string) => void
}

export function ProviderCard({
  provider,
  config,
  keyStorageMode,
  passphrase,
  onUpdateConfig,
  onSelectDefaultModel,
}: ProviderCardProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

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
      setTestMsg({ ok: true, text: 'Key saved locally.' })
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
        text: err instanceof Error ? err.message : 'Failed to list models.',
      })
    } finally {
      setLoadingModels(false)
    }
  }

  const badgeClass =
    provider.badge === 'on-device'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
      : provider.badge === 'free-tier'
        ? 'border-sky-500/30 bg-sky-500/10 text-sky-500'
        : 'border-current/20 opacity-75'

  const badgeLabel =
    provider.badge === 'on-device'
      ? 'On-device'
      : provider.badge === 'free-tier'
        ? 'Free tier'
        : provider.badge === 'custom'
          ? 'Custom'
          : 'Your key'

  return (
    <div className={`rounded-xl border p-3.5 space-y-2.5 ${s.card}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-semibold truncate">{provider.displayName}</h4>
            <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${badgeClass}`}>
              {badgeLabel}
            </span>
          </div>
          <p className="text-[11px] opacity-60 leading-snug mt-1">
            {provider.privacyNote}
          </p>
        </div>

        {provider.keyUrl && (
          <a
            href={provider.keyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[10px] opacity-65 hover:opacity-100 shrink-0"
          >
            Get key <ExternalLink size={10} />
          </a>
        )}
      </div>

      {provider.auth.includes('oauth-pkce') && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              void startOpenRouterConnect(
                keyStorageMode === 'passphrase' ? 'session' : keyStorageMode,
              )
            }
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium ${s.primaryBtn}`}
          >
            Connect with OpenRouter (OAuth)
          </button>
        </div>
      )}

      {requiresKey && (
        <div className="space-y-1.5">
          {keyMeta.hasKey ? (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 opacity-80">
                <KeyRound size={12} />
                Saved key ·•••{keyMeta.last4}
                {keyMeta.locked ? ' (locked)' : ''}
              </span>
              <button
                type="button"
                onClick={() => void handleRemoveKey()}
                className="inline-flex items-center gap-1 text-rose-500 hover:underline"
              >
                <Trash2 size={11} /> Remove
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
                className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none ${s.inputShell}`}
              />
              <button
                type="button"
                onClick={() => void handleSaveKey()}
                disabled={!keyInput.trim()}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-medium disabled:opacity-40 ${s.primaryBtn}`}
              >
                Save
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={testing}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
        >
          {testing && <Loader2 size={11} className="animate-spin" />}
          Test connection
        </button>

        {provider.capabilities.listModels && keyMeta.hasKey && (
          <button
            type="button"
            onClick={() => void handleRefreshModels()}
            disabled={loadingModels}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
          >
            <RefreshCw size={11} className={loadingModels ? 'animate-spin' : ''} />
            Models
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
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
          >
            <Check size={11} />
            Use as default
          </button>
        )}
      </div>

      {models.length > 0 && (
        <div className="pt-1">
          <select
            value={config.modelId || models[0].id}
            onChange={(e) => {
              onUpdateConfig({ modelId: e.target.value })
              onSelectDefaultModel(provider.id, e.target.value)
            }}
            className={`w-full px-2 py-1 rounded-lg border text-[11px] bg-transparent ${s.inputShell}`}
          >
            {models.slice(0, 60).map((m) => (
              <option key={m.id} value={m.id} className="text-zinc-900">
                {m.label} {m.free ? '(Free)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {testMsg && (
        <p className={`text-[11px] ${testMsg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
          {testMsg.text}
        </p>
      )}
    </div>
  )
}
