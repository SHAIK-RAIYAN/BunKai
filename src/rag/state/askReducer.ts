/**
 * Pure state reducer for BunKai Ask chat & streaming lifecycle.
 */

import type { BuiltSource } from '../generation/contextBuilder.ts'
import type {
  AnswerStyle,
  AskScope,
  ChatMessageRecord,
  ChatThreadRecord,
} from '../types.ts'

export interface StreamingState {
  messageId: string
  rawText: string
  phase: 'rewriting' | 'searching' | 'generating'
  sources?: BuiltSource[]
  fallbackNotice?: string
}

export interface AskState {
  activeThreadId: string | null
  threads: ChatThreadRecord[]
  messages: ChatMessageRecord[]
  scope: AskScope | null
  style: AnswerStyle
  streaming: StreamingState | null
  error: { code: string; message: string } | null
}

export function createInitialAskState(
  scope: AskScope | null = null,
  style: AnswerStyle = 'concise',
): AskState {
  return {
    activeThreadId: null,
    threads: [],
    messages: [],
    scope,
    style,
    streaming: null,
    error: null,
  }
}

export type AskAction =
  | { type: 'SET_THREADS'; threads: ChatThreadRecord[] }
  | { type: 'SELECT_THREAD'; threadId: string | null }
  | { type: 'SET_MESSAGES'; messages: ChatMessageRecord[] }
  | { type: 'SET_SCOPE'; scope: AskScope | null }
  | { type: 'SET_STYLE'; style: AnswerStyle }
  | {
      type: 'ASK_START'
      thread: ChatThreadRecord
      userMessage: ChatMessageRecord
      assistantMessageId: string
    }
  | { type: 'ASK_PHASE'; phase: StreamingState['phase'] }
  | { type: 'STREAM_SOURCES'; sources: BuiltSource[] }
  | { type: 'STREAM_DELTA'; text: string }
  | { type: 'STREAM_FALLBACK'; notice: string }
  | { type: 'STREAM_DONE'; message: ChatMessageRecord }
  | { type: 'STREAM_STOPPED'; message: ChatMessageRecord }
  | {
      type: 'STREAM_ERROR'
      error: { code: string; message: string }
      message?: ChatMessageRecord
    }
  | { type: 'CLEAR_ERROR' }

export function askReducer(state: AskState, action: AskAction): AskState {
  switch (action.type) {
    case 'SET_THREADS':
      return { ...state, threads: action.threads }

    case 'SELECT_THREAD':
      return {
        ...state,
        activeThreadId: action.threadId,
        messages: action.threadId ? state.messages : [],
        error: null,
      }

    case 'SET_MESSAGES':
      return { ...state, messages: action.messages }

    case 'SET_SCOPE':
      return { ...state, scope: action.scope }

    case 'SET_STYLE':
      return { ...state, style: action.style }

    case 'ASK_START': {
      const existingIdx = state.threads.findIndex((t) => t.id === action.thread.id)
      const nextThreads =
        existingIdx >= 0
          ? state.threads.map((t, idx) => (idx === existingIdx ? action.thread : t))
          : [action.thread, ...state.threads]

      return {
        ...state,
        activeThreadId: action.thread.id,
        threads: nextThreads,
        messages: [...state.messages, action.userMessage],
        streaming: {
          messageId: action.assistantMessageId,
          rawText: '',
          phase: 'searching',
        },
        error: null,
      }
    }

    case 'ASK_PHASE':
      if (!state.streaming) return state
      return {
        ...state,
        streaming: { ...state.streaming, phase: action.phase },
      }

    case 'STREAM_SOURCES':
      if (!state.streaming) return state
      return {
        ...state,
        streaming: { ...state.streaming, sources: action.sources },
      }

    case 'STREAM_DELTA':
      if (!state.streaming) return state
      return {
        ...state,
        streaming: {
          ...state.streaming,
          rawText: state.streaming.rawText + action.text,
        },
      }

    case 'STREAM_FALLBACK':
      if (!state.streaming) return state
      return {
        ...state,
        streaming: {
          ...state.streaming,
          rawText: '',
          fallbackNotice: action.notice,
        },
      }

    case 'STREAM_DONE':
    case 'STREAM_STOPPED':
      return {
        ...state,
        messages: [...state.messages, action.message],
        streaming: null,
      }

    case 'STREAM_ERROR':
      return {
        ...state,
        messages: action.message ? [...state.messages, action.message] : state.messages,
        streaming: null,
        error: action.error,
      }

    case 'CLEAR_ERROR':
      return { ...state, error: null }
  }
}
