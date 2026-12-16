import { Check, Cloud, Cpu, Search, Settings2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { PROVIDER_CATALOG } from '../../rag/providers/catalog'
import { hasKey } from '../../rag/providers/secrets/keyStore'
import type { AiSettingsV1 } from '../../rag/providers/settings'
import { localEngineManager } from '../../services/localEngineManager'
import { getAskSurfaceClasses } from './themeTokens'

interface ModelPickerProps {
  settings: AiSettingsV1
  searchOnlyMode?: boolean
  onSelect: (providerId: string, modelId: string) => void
  onSelectSearchOnly?: () => void
  onClose: () => void
  onOpenSettings?: () => void
}

export function ModelPicker({
  settings,
  searchOnlyMode = false,
  onSelect,
  onSelectSearchOnly,
  onClose,
  onOpenSettings,
}: ModelPickerProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const menuRef = useRef<HTMLDivElement | null>(null)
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
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onPointerDown)
    return () => {
      active = false
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onPointerDown)
    }
  }, [onClose])

  const activeProviderId = settings.models.default?.providerId ?? 'webllm'
  const activeModelId = settings.models.default?.modelId

  const webllmDef = PROVIDER_CATALOG.find((p) => p.id === 'webllm')
  const connectedProviders = PROVIDER_CATALOG.filter(
    (p) => p.id !== 'webllm' && Boolean(keyMap[p.id]),
  )

  return (
    <div
      ref={menuRef}
      role="listbox"
      aria-label="Choose assistant"
      className={`absolute bottom-full left-3 mb-2 w-[280px] sm:w-[300px] max-h-[55vh] overflow-y-auto rounded-xl border p-1.5 z-40 space-y-1 ${s.popover}`}
    >
      {/* Connected cloud models */}
      {connectedProviders.map((p) => {
        const customId = settings.providers[p.id]?.modelId
        const suggested = p.suggestedModels[0]
        const modelId = customId || suggested?.id
        const modelLabel =
          p.suggestedModels.find((m) => m.id === customId)?.label ||
          customId ||
          suggested?.label
        if (!modelId || !modelLabel) return null
        const selected =
          !searchOnlyMode &&
          activeProviderId === p.id &&
          activeModelId === modelId
        return (
          <button
            key={p.id}
            type="button"
            role="option"
            aria-selected={selected}
            onClick={() => {
              onSelect(p.id, modelId)
              onClose()
            }}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-[12px] transition-colors ${s.rowHover}`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-medium truncate">
                <Cloud size={12} className="shrink-0 opacity-70" />
                <span className="truncate">{modelLabel}</span>
              </div>
              <div className={`text-[11px] truncate ${s.faint}`}>
                {p.displayName} · Connected
              </div>
            </div>
            {selected && <Check size={13} className="shrink-0" />}
          </button>
        )
      })}

      {/* On-device models (only when WebGPU is available) */}
      {webllmDef && webGpuOk &&
        webllmDef.suggestedModels.map((m) => {
          const selected =
            !searchOnlyMode &&
            activeProviderId === 'webllm' &&
            activeModelId === m.id
          const isCached = Boolean(cachedIds[m.id])
          return (
            <button
              key={m.id}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => {
                onSelect('webllm', m.id)
                onClose()
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-[12px] transition-colors ${s.rowHover}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium truncate">
                  <Cpu size={12} className="shrink-0 opacity-70" />
                  <span className="truncate">{m.label}</span>
                </div>
                <div className={`text-[11px] truncate ${s.faint}`}>
                  On this device · {isCached ? 'Ready' : 'Downloads on first use'}
                </div>
              </div>
              {selected && <Check size={13} className="shrink-0" />}
            </button>
          )
        })}

      {/* Always-available instant local passage search */}
      {onSelectSearchOnly && (
        <button
          type="button"
          role="option"
          aria-selected={searchOnlyMode}
          onClick={() => {
            onSelectSearchOnly()
            onClose()
          }}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-[12px] transition-colors ${s.rowHover}`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-medium truncate">
              <Search size={12} className="shrink-0 opacity-70" />
              <span>Passage search only</span>
            </div>
            <div className={`text-[11px] truncate ${s.faint}`}>
              Instant quotes without an AI model
            </div>
          </div>
          {searchOnlyMode && <Check size={13} className="shrink-0" />}
        </button>
      )}

      {!webGpuOk && connectedProviders.length === 0 && (
        <p className={`px-2.5 py-1.5 text-[11px] leading-snug ${s.faint}`}>
          On-device AI needs WebGPU. Connect a cloud key to generate written answers.
        </p>
      )}

      {onOpenSettings && (
        <div className={`pt-1 mt-1 border-t ${s.border}`}>
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenSettings()
            }}
            className={`w-full flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-left text-[12px] font-medium transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
          >
            <Settings2 size={12} className="shrink-0 opacity-75" />
            <span>
              {connectedProviders.length > 0
                ? 'Manage AI providers…'
                : 'Connect AI provider…'}
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
