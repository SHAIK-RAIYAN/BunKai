/**
 * Tiny zero-dependency external store for Ask panel open/collapsed/progress state.
 * Safe to import from eager shell/header/companion-bar code without pulling src/rag/**.
 */

export interface AskLauncherSnapshot {
  isOpen: boolean
  hasOpened: boolean
  isMobileCollapsed: boolean
  miniBarLabel: string | null
  isStreaming: boolean
  indexProgress: number | null
  wordHelperOpen: boolean
}

let state: AskLauncherSnapshot = {
  isOpen: false,
  hasOpened: false,
  isMobileCollapsed: false,
  miniBarLabel: null,
  isStreaming: false,
  indexProgress: null,
  wordHelperOpen: false,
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
}
