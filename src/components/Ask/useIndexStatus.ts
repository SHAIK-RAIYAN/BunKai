import { useCallback, useEffect, useState } from 'react'
import { getAllRagDocs, getRagDoc } from '../../rag/db/ragDb'
import {
  ingestController,
  type IngestProgressSnapshot,
} from '../../rag/ingest/ingestController'
import { askLauncherState } from '../../rag/state/askLauncherState'
import type { RagDocRecord } from '../../rag/types'

export function useIndexStatus(documentId: string | null) {
  const [doc, setDoc] = useState<RagDocRecord | null>(null)
  const [allReadyDocs, setAllReadyDocs] = useState<RagDocRecord[]>([])
  const [snapshot, setSnapshot] = useState<IngestProgressSnapshot | null>(() =>
    documentId ? (ingestController.getSnapshot(documentId) ?? null) : null,
  )

  const refresh = useCallback(async () => {
    try {
      const [single, all] = await Promise.all([
        documentId ? getRagDoc(documentId) : Promise.resolve(null),
        getAllRagDocs(),
      ])
      setDoc(single)
      setAllReadyDocs(all.filter((d) => d.status === 'ready'))
    } catch {
      // Ignore IDB read errors during teardown
    }
  }, [documentId])

  useEffect(() => {
    let active = true
    setSnapshot(documentId ? (ingestController.getSnapshot(documentId) ?? null) : null)

    void Promise.all([
      documentId ? getRagDoc(documentId) : Promise.resolve(null),
      getAllRagDocs(),
    ])
      .then(([single, all]) => {
        if (!active) return
        setDoc(single)
        setAllReadyDocs(all.filter((d) => d.status === 'ready'))
      })
      .catch(() => {})

    const unsub = ingestController.subscribe((snap) => {
      if (!documentId || snap.documentId === documentId) {
        setSnapshot(snap)
        const activeJob =
          snap.status === 'extracting' ||
          snap.status === 'chunked' ||
          snap.status === 'embedding'
        if (activeJob && snap.total > 0) {
          askLauncherState.setIndexProgress(snap.done / snap.total)
        } else if (activeJob) {
          askLauncherState.setIndexProgress(0.05)
        } else {
          askLauncherState.setIndexProgress(null)
        }
        if (
          snap.status === 'ready' ||
          snap.status === 'paused' ||
          snap.status === 'failed' ||
          snap.status === 'none'
        ) {
          void refresh()
        }
      }
    })
    return () => {
      active = false
      unsub()
      askLauncherState.setIndexProgress(null)
    }
  }, [documentId, refresh])

  const prepare = useCallback(async () => {
    if (!documentId) return
    try {
      await ingestController.prepare(documentId)
    } catch {
      // ingestController records failure on snapshot & rag_docs; refresh below exposes error details
    } finally {
      await refresh()
    }
  }, [documentId, refresh])

  const pause = useCallback(async () => {
    if (!documentId) return
    try {
      await ingestController.pause(documentId)
    } finally {
      await refresh()
    }
  }, [documentId, refresh])

  const resume = useCallback(async () => {
    if (!documentId) return
    try {
      await ingestController.resume(documentId)
    } catch {
      // Failure recorded on snapshot & rag_docs
    } finally {
      await refresh()
    }
  }, [documentId, refresh])

  const cancel = useCallback(async () => {
    if (!documentId) return
    try {
      await ingestController.cancel(documentId)
      setSnapshot(null)
    } finally {
      await refresh()
    }
  }, [documentId, refresh])

  const rebuild = useCallback(async () => {
    if (!documentId) return
    try {
      await ingestController.cancel(documentId)
      await ingestController.prepare(documentId)
    } catch {
      // Failure recorded on snapshot & rag_docs
    } finally {
      await refresh()
    }
  }, [documentId, refresh])

  const enableOcr = useCallback(async () => {
    if (!documentId) return
    try {
      await ingestController.runOcr(documentId)
    } catch {
      // Failure recorded on snapshot & rag_docs
    } finally {
      await refresh()
    }
  }, [documentId, refresh])

  const effectiveStatus = snapshot?.status ?? doc?.status ?? 'none'
  const isPreparing =
    effectiveStatus === 'extracting' ||
    effectiveStatus === 'chunked' ||
    effectiveStatus === 'embedding'

  const percent =
    snapshot && snapshot.total > 0
      ? Math.min(100, Math.round((snapshot.done / snapshot.total) * 100))
      : doc && doc.chunkCount > 0
        ? Math.min(100, Math.round((doc.embeddedCount / doc.chunkCount) * 100))
        : 0

  return {
    doc,
    allReadyDocs,
    snapshot,
    effectiveStatus,
    isPreparing,
    percent,
    prepare,
    pause,
    resume,
    cancel,
    rebuild,
    enableOcr,
    refresh,
  }
}
