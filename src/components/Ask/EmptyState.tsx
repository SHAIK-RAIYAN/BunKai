import { ArrowRight, Settings2 } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { getAskSurfaceClasses } from './themeTokens'

interface EmptyStateProps {
  bookTitle: string
  currentUnitLabel: string | null
  isLibraryMode?: boolean
  isReady: boolean
  isPreparing?: boolean
  hasAiModel?: boolean
  onAskPrompt: (question: string) => void
  onRunBookTask?: (kind: 'summary' | 'recap' | 'study') => void
  onPrefillFind?: (prefix?: string) => void
  onPassageSearch?: () => void
  onOpenSettings?: () => void
  onPrepare?: () => void
}

export function EmptyState({
  bookTitle,
  currentUnitLabel,
  isLibraryMode = false,
  isReady,
  isPreparing = false,
  hasAiModel = true,
  onAskPrompt,
  onRunBookTask,
  onPrefillFind,
  onPassageSearch,
  onOpenSettings,
  onPrepare,
}: EmptyStateProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  if (!isReady) {
    return (
      <div className="flex-1 flex flex-col justify-center px-6 py-8">
        <div className="max-w-xs space-y-3">
          <p className={`text-[12px] truncate ${s.faint}`}>{bookTitle}</p>
          <h3 className="text-[15px] font-semibold tracking-[-0.015em] leading-snug">
            {isPreparing ? 'Preparing your book' : 'Prepare this book to ask questions'}
          </h3>
          <p className={`text-[13px] leading-relaxed ${s.muted}`}>
            {isPreparing
              ? 'Everything stays on your device. You can keep reading while this finishes.'
              : 'BunKai indexes passages locally so every answer cites exact places in the book.'}
          </p>
          {!isPreparing && onPrepare && (
            <button
              type="button"
              onClick={onPrepare}
              className={`mt-1 inline-flex items-center justify-center h-9 px-4 rounded-lg text-[12px] font-medium transition-transform active:scale-[0.97] ${s.primaryBtn}`}
            >
              Prepare book
            </button>
          )}
        </div>
      </div>
    )
  }

  const chapterSummaryLabel =
    currentUnitLabel && currentUnitLabel.length <= 28
      ? `Summarize ${currentUnitLabel}`
      : isLibraryMode
        ? 'Summarize common themes'
        : 'Summarize this chapter'

  const suggestions = hasAiModel
    ? [
        {
          label: isLibraryMode ? 'What are these books about?' : 'What is this book about?',
          onClick: () =>
            onAskPrompt(
              isLibraryMode
                ? 'What are these books about overall?'
                : 'Explain what this book is about.',
            ),
        },
        {
          label: chapterSummaryLabel,
          onClick: () =>
            onRunBookTask
              ? onRunBookTask('summary')
              : onAskPrompt('Summarize the main points across these books.'),
        },
        {
          label: isLibraryMode ? 'Find across your books' : 'Find something in this book',
          onClick: () => {
            if (onPrefillFind) {
              onPrefillFind('Find passages about ')
            } else if (onPassageSearch) {
              onPassageSearch()
            } else {
              onAskPrompt('What are the main ideas so far?')
            }
          },
        },
      ]
    : [
        {
          label: isLibraryMode ? 'Search passages across books' : 'Search passages in this book',
          onClick: () => {
            if (onPrefillFind) {
              onPrefillFind('')
            } else if (onPassageSearch) {
              onPassageSearch()
            }
          },
        },
        {
          label: 'Find key quotes on a topic',
          onClick: () => {
            if (onPrefillFind) {
              onPrefillFind('main concept ')
            } else if (onPassageSearch) {
              onPassageSearch()
            }
          },
        },
      ]

  return (
    <div className="flex-1 flex flex-col justify-center overflow-y-auto px-5 py-6">
      <div className="space-y-5">
        <div className="space-y-1">
          <h3 className="text-[15px] font-semibold tracking-[-0.015em]">
            {hasAiModel
              ? isLibraryMode
                ? 'Ask across your library'
                : 'Ready to ask questions'
              : 'Passage search ready'}
          </h3>
          <p className={`text-[12.5px] leading-relaxed ${s.muted}`}>
            {hasAiModel
              ? `Answers stay grounded in ${isLibraryMode ? 'your prepared books' : 'the book'}, with clickable sources.`
              : 'Finds exact matching quotes locally. Connect an AI provider for written answers.'}
          </p>
        </div>

        <div className="space-y-1.5">
          {suggestions.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className={`group w-full px-3.5 py-2.5 rounded-xl border text-left text-[13px] flex items-center justify-between gap-2 transition-colors active:scale-[0.99] ${s.card} ${s.cardHover}`}
            >
              <span className="truncate font-normal">{item.label}</span>
              <ArrowRight
                size={13}
                className={`shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${s.faint}`}
              />
            </button>
          ))}

          {!hasAiModel && onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-[13px] flex items-center justify-between gap-2 transition-colors active:scale-[0.99] ${s.card} ${s.cardHover}`}
            >
              <span className="truncate font-medium">Connect AI provider or local model…</span>
              <Settings2 size={13} className={`shrink-0 ${s.faint}`} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
