import { GraduationCap, History, ListTree, Search } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { getAskSurfaceClasses } from './themeTokens'

interface EmptyStateProps {
  bookTitle: string
  currentUnitLabel: string | null
  isReady: boolean
  onAskPrompt: (question: string) => void
  onRunBookTask?: (kind: 'summary' | 'recap' | 'study') => void
  onPassageSearch: () => void
  onPrepare?: () => void
}

export function EmptyState({
  bookTitle,
  currentUnitLabel,
  isReady,
  onAskPrompt,
  onRunBookTask,
  onPassageSearch,
  onPrepare,
}: EmptyStateProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  const sampleQuestions = [
    'Who are the main characters or key subjects?',
    'What are the key ideas in this chapter?',
    currentUnitLabel
      ? `Explain ${currentUnitLabel} simply`
      : 'Summarize what happens so far',
  ]

  const quickActions = [
    {
      label: 'Summarize this chapter',
      icon: ListTree,
      onClick: () =>
        onRunBookTask
          ? onRunBookTask('summary')
          : onAskPrompt(
              currentUnitLabel
                ? `Summarize ${currentUnitLabel} clearly with key points.`
                : 'Summarize the main points of this section.',
            ),
    },
    {
      label: 'Recap the story so far',
      icon: History,
      onClick: () =>
        onRunBookTask
          ? onRunBookTask('recap')
          : onAskPrompt('Recap the key events and ideas up to this point.'),
    },
    {
      label: 'Make flashcards for this chapter',
      icon: GraduationCap,
      onClick: () =>
        onRunBookTask
          ? onRunBookTask('study')
          : onAskPrompt('List 5 key concepts or terms from this chapter with short definitions.'),
    },
    {
      label: 'Find a passage…',
      icon: Search,
      onClick: onPassageSearch,
    },
  ]

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5">
      <div className="text-center space-y-1.5 py-2">
        <h3 className="text-sm font-semibold tracking-tight truncate">
          Ask anything about {bookTitle}.
        </h3>
        <p className="font-serif text-xs opacity-70">
          Answers come from the book, with sources.
        </p>
        {!isReady && onPrepare && (
          <button
            type="button"
            onClick={onPrepare}
            className={`mt-2 px-3.5 py-1.5 rounded-lg text-xs font-medium active:scale-[0.97] ${s.primaryBtn}`}
          >
            Prepare book to ask questions
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider opacity-40">
          Quick actions
        </div>
        {quickActions.map((act) => {
          const Icon = act.icon
          return (
            <button
              key={act.label}
              type="button"
              disabled={!isReady}
              onClick={act.onClick}
              className={`w-full px-3 py-2 rounded-lg text-left border text-xs flex items-center justify-between gap-2 transition-colors active:scale-[0.99] disabled:opacity-45 ${s.card} ${s.cardHover}`}
            >
              <span className="flex items-center gap-2 truncate">
                <Icon size={13} className="shrink-0 opacity-70" />
                <span className="truncate">{act.label}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider opacity-40">
          Try asking
        </div>
        {sampleQuestions.map((q) => (
          <button
            key={q}
            type="button"
            disabled={!isReady}
            onClick={() => onAskPrompt(q)}
            className={`w-full px-3 py-2 rounded-lg text-left border text-xs flex items-center justify-between gap-2 transition-colors active:scale-[0.99] disabled:opacity-45 ${s.card} ${s.cardHover}`}
          >
            <span className="truncate">{q}</span>
            <Search size={12} className="shrink-0 opacity-40" />
          </button>
        ))}
      </div>
    </div>
  )
}
