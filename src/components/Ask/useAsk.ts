import { createContext, useContext } from 'react'
import type {
  AnswerStyle,
  AskScope,
  ChatMessageRecord,
  ChatThreadRecord,
  Citation,
  RagDocRecord,
} from '../../rag/types'
import type { AiSettingsV1 } from '../../rag/providers/settings'
import type { ResolvedModelSelection } from '../../rag/providers/types'
import type { AskState } from '../../rag/state/askReducer'
import type { IngestProgressSnapshot } from '../../rag/ingest/ingestController'

export interface PendingConsentRequest {
  providerId: string
  modelId: string
  displayName: string
  privacyNote: string
  termsUrl?: string
}

export interface AskContextValue {
  documentId: string | null
  bookTitle: string
  currentUnitIndex: number | null
  currentUnitLabel: string | null
  state: AskState
  settings: AiSettingsV1
  activeSelection: ResolvedModelSelection | null
  spoilerGuard: boolean
  focusContext: { text: string; locatorHref?: string } | null
  pendingConsent: PendingConsentRequest | null
  threadListOpen: boolean
  setThreadListOpen: (open: boolean) => void
  indexStatus: {
    doc: RagDocRecord | null
    allReadyDocs: RagDocRecord[]
    snapshot: IngestProgressSnapshot | null
    effectiveStatus: string
    isPreparing: boolean
    percent: number
    prepare: () => Promise<void>
    pause: () => Promise<void>
    resume: () => Promise<void>
    cancel: () => Promise<void>
    rebuild: () => Promise<void>
    enableOcr: () => Promise<void>
    refresh: () => Promise<void>
  }
  askQuestion: (question: string) => Promise<void>
  runBookTask: (kind: 'summary' | 'recap' | 'study') => Promise<void>
  searchPassagesOnly: (query: string) => Promise<void>
  stopGenerating: () => void
  retryMessage: (messageId: string, override?: { providerId: string; modelId: string }) => Promise<void>
  deleteMessageById: (messageId: string) => void
  newChat: () => void
  selectThread: (threadId: string) => Promise<void>
  renameThreadById: (threadId: string, title: string) => Promise<void>
  deleteThreadById: (threadId: string) => Promise<void>
  setScope: (scope: AskScope) => void
  setStyle: (style: AnswerStyle) => void
  toggleSpoilerGuard: () => void
  setFocusContext: (ctx: { text: string; locatorHref?: string } | null) => void
  selectModel: (providerId: string, modelId: string) => Promise<void>
  confirmConsent: () => Promise<void>
  cancelConsent: () => void
  navigateToCitation: (citation: Citation) => void
  onOpenAiSettings?: () => void
  threads: ChatThreadRecord[]
  messages: ChatMessageRecord[]
}

export const AskContext = createContext<AskContextValue | null>(null)

export function useAsk(): AskContextValue {
  const ctx = useContext(AskContext)
  if (!ctx) {
    throw new Error('useAsk must be used inside <AskProvider>')
  }
  return ctx
}
