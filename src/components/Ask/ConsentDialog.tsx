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
      className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
    >
      <div className={`w-full max-w-sm rounded-2xl border p-4 space-y-3 ${s.panel}`}>
        <h3 id="ask-consent-title" className="text-sm font-semibold tracking-tight">
          Send excerpts to {pending.displayName}?
        </h3>
        <p className="text-xs leading-relaxed opacity-80">
          To answer your question, BunKai will send your question and a few short
          matching passages (not the whole book) directly from your browser to{' '}
          {pending.displayName}. Your API key stays on this device.
        </p>
        <p className={`text-[11px] p-2.5 rounded-lg border opacity-85 ${s.card}`}>
          {pending.privacyNote}
        </p>
        {pending.termsUrl && (
          <a
            href={pending.termsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-[11px] underline opacity-70 hover:opacity-100"
          >
            Provider terms & privacy
          </a>
        )}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${s.pillIdle}`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${s.primaryBtn}`}
          >
            Continue with {pending.displayName}
          </button>
        </div>
      </div>
    </div>
  )
}
