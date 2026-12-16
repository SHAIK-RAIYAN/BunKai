import { useTheme } from '../../context/ThemeContext'
import type { PendingConsentRequest } from './useAsk'
import { getAskSurfaceClasses } from './themeTokens'

interface ConsentDialogProps {
  pending: PendingConsentRequest
  onConfirm: () => void
  onCancel: () => void
}

export function ConsentDialog({ pending, onConfirm, onCancel }: ConsentDialogProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ask-consent-title"
      className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
    >
      <div className={`w-full max-w-sm rounded-2xl border p-4 space-y-3 ${s.panel}`}>
        <h3 id="ask-consent-title" className="text-[14px] font-semibold tracking-[-0.015em]">
          Send short excerpts to {pending.displayName}?
        </h3>
        <p className={`text-[12.5px] leading-relaxed ${s.muted}`}>
          Only your question and a few relevant passages are sent directly from your
          browser. Your full book and API key stay on this device.
        </p>
        <p className={`text-[11.5px] leading-relaxed px-3 py-2 rounded-lg border ${s.card} ${s.muted}`}>
          {pending.privacyNote}
        </p>
        {pending.termsUrl && (
          <a
            href={pending.termsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-block text-[11px] underline underline-offset-2 ${s.muted} hover:text-current`}
          >
            Provider terms &amp; privacy
          </a>
        )}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className={`h-8 px-3 rounded-lg text-[12px] font-medium transition-colors ${s.pillIdle}`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`h-8 px-3.5 rounded-lg text-[12px] font-medium transition-transform active:scale-[0.97] ${s.primaryBtn}`}
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  )
}
