import { Check, Cloud, Cpu, KeyRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { PROVIDER_CATALOG } from '../../rag/providers/catalog'
import { hasKey } from '../../rag/providers/secrets/keyStore'
import type { AiSettingsV1 } from '../../rag/providers/settings'
import { localEngineManager } from '../../services/localEngineManager'
import { getAskSurfaceClasses } from './themeTokens'

interface ModelPickerProps {
  settings: AiSettingsV1
  onSelect: (providerId: string, modelId: string) => void
  onClose: () => void
  onOpenSettings?: () => void
}

export function ModelPicker({
  settings,
  onSelect,
  onClose,
  onOpenSettings,
}: ModelPickerProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const [webGpuOk, setWebGpuOk] = useState<boolean>(true)
  const [cachedIds, setCachedIds] = useState<Record<string, boolean>>({})
  const [keyMap, setKeyMap] = useState<Record<string, boolean>>({})

  useEffect(() => {
    let active = true
    void localEngineManager.checkWebGPUSupport().then(async (res) => {
      if (!active) return
      setWebGpuOk(res.supported)
      const webllmDef = PROVIDER_CATALOG.find((p) => p.id === 'webllm')
      if (webllmDef) {
        const entries = await Promise.all(
          webllmDef.suggestedModels.map(async (m) => [
            m.id,
            await localEngineManager.isCached(m.id),
          ]),
        )
        if (active) setCachedIds(Object.fromEntries(entries))
      }
    })
    void Promise.all(
      PROVIDER_CATALOG.map(async (p) => [p.id, await hasKey(p.id)]),
    ).then((entries) => {
      if (active) setKeyMap(Object.fromEntries(entries))
    })

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      active = false
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const activeProviderId = settings.models.default?.providerId ?? 'webllm'
  const activeModelId = settings.models.default?.modelId

  const webllmDef = PROVIDER_CATALOG.find((p) => p.id === 'webllm')
  const freeProviders = PROVIDER_CATALOG.filter((p) => p.freeTier === 'yes')
  const paidProviders = PROVIDER_CATALOG.filter(
    (p) => p.freeTier === 'no' || p.freeTier === 'trial',
  )

  return (
    <div
      role="listbox"
      aria-label="Choose AI model"
      className={`absolute bottom-full left-0 mb-2 w-[310px] sm:w-[340px] max-h-[58vh] overflow-y-auto rounded-xl border p-2 backdrop-blur-xl z-40 space-y-2 ${s.panel}`}
    >
      {webllmDef && (
        <div>
          <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider opacity-40">
            On this device
          </div>
          {webllmDef.suggestedModels.map((m) => {
            const selected =
              activeProviderId === 'webllm' && activeModelId === m.id
            const isCached = Boolean(cachedIds[m.id])
            return (
              <button
                key={m.id}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={!webGpuOk}
                onClick={() => {
                  onSelect('webllm', m.id)
                  onClose()
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs disabled:opacity-40 ${s.rowHover}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-medium truncate">
                    <Cpu size={12} className="shrink-0 opacity-70" />
                    <span className="truncate">{m.label}</span>
                  </div>
                  <div className="text-[10px] opacity-55">
                    {!webGpuOk
                      ? 'Needs WebGPU — not available in this browser'
                      : isCached
                        ? 'Cached on device'
                        : 'Downloads on first use'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-500">
                    On-device
                  </span>
                  {selected && <Check size={13} />}
                </div>
              </button>
            )
          })}
        </div>
      )}

      <div>
        <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider opacity-40">
          Free (limits apply)
        </div>
        {freeProviders.map((p) => {
          const model = p.suggestedModels[0]
          if (!model) return null
          const selected =
            activeProviderId === p.id && activeModelId === model.id
          const hasCred = Boolean(keyMap[p.id])
          return (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => {
                onSelect(p.id, model.id)
                onClose()
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs ${s.rowHover}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium truncate">
                  <Cloud size={12} className="shrink-0 opacity-70" />
                  <span className="truncate">{model.label}</span>
                </div>
                <div className="text-[10px] opacity-55">
                  {p.displayName} · {hasCred ? 'Key saved' : 'Needs free key'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-sky-500/30 bg-sky-500/10 text-sky-500">
                  Free tier
                </span>
                {selected && <Check size={13} />}
              </div>
            </button>
          )
        })}
      </div>

      <div>
        <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider opacity-40">
          Your keys
        </div>
        {paidProviders.map((p) => {
          const model = p.suggestedModels[0]
          if (!model) return null
          const selected =
            activeProviderId === p.id && activeModelId === model.id
          const hasCred = Boolean(keyMap[p.id])
          return (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => {
                onSelect(p.id, model.id)
                onClose()
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs ${s.rowHover}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium truncate">
                  <KeyRound size={12} className="shrink-0 opacity-70" />
                  <span className="truncate">{model.label}</span>
                </div>
                <div className="text-[10px] opacity-55">
                  {p.displayName} · {hasCred ? 'Key saved' : 'Add key in Settings'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-current/20 opacity-75">
                  Your key
                </span>
                {selected && <Check size={13} />}
              </div>
            </button>
          )
        })}
      </div>

      {onOpenSettings && (
        <div className={`pt-1.5 border-t ${s.border}`}>
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenSettings()
            }}
            className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-medium opacity-80 hover:opacity-100 ${s.rowHover}`}
          >
            Manage providers & keys…
          </button>
        </div>
      )}
    </div>
  )
}
