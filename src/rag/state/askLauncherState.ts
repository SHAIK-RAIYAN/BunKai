/**
 * Tiny zero-dependency external store for Ask panel open/collapsed/progress/selection state.
 * Safe to import from eager shell/header/companion-bar code without pulling src/rag/**.
 */

export interface PendingSelectionContext {
  text: string
  locatorHref?: string
}

export interface PendingCitationNav {
  documentId: string
  href: string
}

export interface AskLauncherSnapshot {
  isOpen: boolean
  hasOpened: boolean
  isMobileCollapsed: boolean
  miniBarLabel: string | null
  isStreaming: boolean
  indexProgress: number | null
  wordHelperOpen: boolean
  pendingSelection: PendingSelectionContext | null
  pendingCitationNav: PendingCitationNav | null
}

let state: AskLauncherSnapshot = {
  isOpen: false,
  hasOpened: false,
  isMobileCollapsed: false,
  miniBarLabel: null,
  isStreaming: false,
  indexProgress: null,
  wordHelperOpen: false,
  pendingSelection: null,
  pendingCitationNav: null,
}

const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

export const askLauncherState = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },

  getSnapshot(): AskLauncherSnapshot {
    return state
  },

  openAsk(): void {
    if (state.isOpen && !state.isMobileCollapsed && !state.wordHelperOpen) return
    state = {
      ...state,
      isOpen: true,
      hasOpened: true,
      isMobileCollapsed: false,
      wordHelperOpen: false,
    }
    emit()
  },

  closeAsk(): void {
    if (!state.isOpen && !state.isMobileCollapsed) return
    state = {
      ...state,
      isOpen: false,
      isMobileCollapsed: false,
      miniBarLabel: null,
    }
    emit()
  },

  toggleAsk(): void {
    if (state.isOpen && !state.isMobileCollapsed) {
      this.closeAsk()
    } else {
      this.openAsk()
    }
  },

  collapseMobileToMiniBar(label: string): void {
    state = {
      ...state,
      isOpen: true,
      isMobileCollapsed: true,
      miniBarLabel: label,
    }
    emit()
  },

  expandMobileFromMiniBar(): void {
    state = {
      ...state,
      isOpen: true,
      isMobileCollapsed: false,
      miniBarLabel: null,
    }
    emit()
  },

  setStreaming(isStreaming: boolean): void {
    if (state.isStreaming === isStreaming) return
    state = { ...state, isStreaming }
    emit()
  },

  setIndexProgress(indexProgress: number | null): void {
    if (state.indexProgress === indexProgress) return
    state = { ...state, indexProgress }
    emit()
  },

  setWordHelperOpen(wordHelperOpen: boolean): void {
    if (state.wordHelperOpen === wordHelperOpen) return
    state = {
      ...state,
      wordHelperOpen,
      isOpen: wordHelperOpen ? false : state.isOpen,
      isMobileCollapsed: wordHelperOpen ? false : state.isMobileCollapsed,
    }
    emit()
  },

  setPendingSelection(pendingSelection: PendingSelectionContext | null): void {
    state = { ...state, pendingSelection }
    emit()
  },

  requestCrossBookNavigation(documentId: string, href: string): void {
    state = { ...state, pendingCitationNav: { documentId, href } }
    emit()
  },

  clearPendingCitationNav(): void {
    if (!state.pendingCitationNav) return
    state = { ...state, pendingCitationNav: null }
    emit()
  },
}
