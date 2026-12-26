import { useState, useEffect, useCallback, lazy, Suspense } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider, useToast } from './context/ToastContext'
import { SidebarProvider, useSidebar } from './components/Layout/SidebarContext'
import { HomePage } from './components/Home/HomePage'
import { WordHelper } from './components/ChatBot/WordHelper'
import { usePersistence } from './hooks/usePersistence'
import { updateDocumentMetadata, formatIndexedDbError } from './lib/db'
import { askLauncherState } from './rag/state/askLauncherState'
import type { DocumentMetadata, ReadingProgress, StoredDocument } from './types'

const AppShell = lazy(() => import('./components/Layout/AppShell').then((m) => ({ default: m.AppShell })))
const LibraryView = lazy(() => import('./components/Views/LibraryView').then((m) => ({ default: m.LibraryView })))
const ReaderWorkspace = lazy(() =>
  import('./components/Reader/ReaderWorkspace').then((m) => ({ default: m.ReaderWorkspace })),
)

type ViewMode = 'home' | 'library' | 'reader'

function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

function getViewFromPath(pathname: string): ViewMode {
  return normalizePath(pathname) === '/library' ? 'library' : 'home'
}

function AppContent() {
  const [currentView, setCurrentView] = useState<ViewMode>(() =>
    typeof window !== 'undefined' ? getViewFromPath(window.location.pathname) : 'home',
  )
  const [activeDocument, setActiveDocument] = useState<StoredDocument | null>(null)
  const [initialProgress, setInitialProgress] = useState<ReadingProgress | null>(null)

  const { loadDocument, getReadingProgress, loadAllDocuments, importDocument } = usePersistence()
  const { setToc, currentHref } = useSidebar()
  const { addToast } = useToast()

  // On mount, initialize storage & legacy migrations
  useEffect(() => {
    loadAllDocuments().catch((err) => {
      console.warn('Failed to load initial library state:', err)
    })

    const params = new URLSearchParams(window.location.search)

    // Dev-only (?ragdebug=1) provider test hook
    if (import.meta.env.DEV && params.get('ragdebug') === '1') {
      void import('./rag/providers/debugHelper')
        .then((mod) => mod.registerProviderDebugHook())
        .catch(() => {})
    }

    // Handle OpenRouter OAuth PKCE callback if present in URL
    if (params.get('oauth') === 'openrouter') {
      const search = window.location.search
      const cleanUrl = `${window.location.pathname}${window.location.hash}`
      window.history.replaceState(null, '', cleanUrl)
      void import('./rag/providers/oauth/openrouterPkce')
        .then((mod) => mod.completeOpenRouterConnect(search))
        .then((res) => {
          if (!res.ok && res.error) {
            console.warn('OpenRouter PKCE error:', res.error)
          }
        })
        .catch((err) => {
          console.warn('OpenRouter PKCE callback failed:', err)
        })
    }
  }, [loadAllDocuments])

  // Manage body scroll: allow scrolling on home page, isolate scroll inside reader & library
  useEffect(() => {
    if (currentView === 'home') {
      document.body.style.overflowY = 'auto'
      document.body.style.overflowX = 'hidden'
    } else {
      document.body.style.overflow = 'hidden'
    }
  }, [currentView])

  // Sync view with browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const nextView = getViewFromPath(window.location.pathname)
      setActiveDocument(null)
      setInitialProgress(null)
      setToc([])
      setCurrentView(nextView)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [setToc])

  // Open document by ID
  const handleOpenDocument = useCallback(
    async (documentId: string) => {
      try {
        const doc = await loadDocument(documentId)
        if (!doc) {
          addToast('Could not load document from local storage.', 'error')
          return
        }

        const now = Date.now()
        updateDocumentMetadata(documentId, { lastOpenedAt: now }).catch((err) => {
          console.warn('Failed to update lastOpenedAt:', err)
        })

        const progress = await getReadingProgress(documentId)
        setActiveDocument({
          ...doc,
          metadata: { ...doc.metadata, lastOpenedAt: now },
        })
        setInitialProgress(progress)
        setToc([])
        setCurrentView('reader')
      } catch (err: unknown) {
        console.error('Error opening document:', err)
        const message = err instanceof Error ? err.message : 'Failed to open document'
        addToast(message, 'error')
      }
    },
    [loadDocument, getReadingProgress, addToast, setToc],
  )

  // Cross-book citation navigation from Library or multi-book Ask
  useEffect(() => {
    return askLauncherState.subscribe(() => {
      const pending = askLauncherState.getSnapshot().pendingCitationNav
      if (pending && pending.documentId !== activeDocument?.metadata.id) {
        void handleOpenDocument(pending.documentId)
      }
    })
  }, [activeDocument?.metadata.id, handleOpenDocument])

  // Document imported from Library drag & drop
  const handleDocumentImported = useCallback(
    (metadata: DocumentMetadata) => {
      handleOpenDocument(metadata.id)
    },
    [handleOpenDocument],
  )

  // Direct document import from Homepage CTA
  const handleDirectImport = useCallback(
    async (file: File) => {
      try {
        const { metadata, isDuplicate } = await importDocument(file)
        if (isDuplicate) {
          addToast(`"${metadata.title}" is already in your library. Resuming...`, 'info')
        } else {
          addToast(`Imported "${metadata.title}" successfully.`, 'success')
        }
        await handleOpenDocument(metadata.id)
      } catch (err: unknown) {
        console.error('Import error:', err)
        const message =
          typeof err === 'string' && err.trim()
            ? err
            : formatIndexedDbError(err, 'Could not import this document.').message
        addToast(message, 'error')
      }
    },
    [importDocument, addToast, handleOpenDocument],
  )

  // Open Library (updates URL to /library)
  const handleOpenLibrary = useCallback(() => {
    if (normalizePath(window.location.pathname) !== '/library') {
      window.history.pushState({ view: 'library' }, '', '/library')
    }
    setCurrentView('library')
  }, [])

  // Back to Library
  const handleBackToLibrary = useCallback(() => {
    askLauncherState.closeAsk()
    setActiveDocument(null)
    setInitialProgress(null)
    setToc([])
    if (normalizePath(window.location.pathname) !== '/library') {
      window.history.pushState({ view: 'library' }, '', '/library')
    }
    setCurrentView('library')
  }, [setToc])

  // Back to Home
  const handleBackToHome = useCallback(() => {
    askLauncherState.closeAsk()
    setActiveDocument(null)
    setInitialProgress(null)
    setToc([])
    if (normalizePath(window.location.pathname) !== '/') {
      window.history.pushState({ view: 'home' }, '', '/')
    }
    setCurrentView('home')
  }, [setToc])

  const handleUpdateMetadata = useCallback((updates: Partial<DocumentMetadata>) => {
    setActiveDocument((prev) => {
      if (!prev) return null
      return {
        ...prev,
        metadata: {
          ...prev.metadata,
          ...updates,
        },
      }
    })
  }, [])

  return (
    <>
      {currentView === 'home' ? (
        <HomePage
          onOpenLibrary={handleOpenLibrary}
          onImportDocument={handleDirectImport}
        />
      ) : (
        <Suspense fallback={null}>
          <AppShell
            title={activeDocument?.metadata.title}
            format={activeDocument?.metadata.format}
            showBackButton={currentView === 'reader'}
            onBackToLibrary={handleBackToLibrary}
            onBackToHome={handleBackToHome}
            currentLocationHref={currentHref || initialProgress?.epubCfi || initialProgress?.epubHref}
          >
            <AnimatePresence mode="wait">
              {currentView === 'library' ? (
                <motion.div
                  key="library"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                  className="h-full w-full"
                >
                  <LibraryView
                    onOpenDocument={handleOpenDocument}
                    onDocumentImported={handleDocumentImported}
                  />
                </motion.div>
              ) : currentView === 'reader' && activeDocument ? (
                <motion.div
                  key={`reader-${activeDocument.metadata.id}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="h-full w-full"
                >
                  <ReaderWorkspace
                    documentMeta={activeDocument.metadata}
                    fileBlob={activeDocument.fileBlob}
                    initialProgress={initialProgress}
                    onUpdateMetadata={handleUpdateMetadata}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </AppShell>
        </Suspense>
      )}

      {/* Floating Reading Lexicon & Contextual Word Helper (home & library views) */}
      {currentView !== 'reader' && <WordHelper />}
    </>
  )
}

function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <SidebarProvider>
          <AppContent />
        </SidebarProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}

export default App
