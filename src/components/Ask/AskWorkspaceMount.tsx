import { useState } from 'react'
import { AiSettingsSheet } from './AiSettingsSheet'
import { AskPanel } from './AskPanel'
import { AskProvider } from './AskProvider'

interface AskWorkspaceMountProps {
  documentId: string | null
  bookTitle: string
  currentUnitIndex?: number | null
  currentUnitLabel?: string | null
  isImmersive?: boolean
}

export function AskWorkspaceMount({
  documentId,
  bookTitle,
  currentUnitIndex = null,
  currentUnitLabel = null,
  isImmersive = false,
}: AskWorkspaceMountProps) {
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false)

  return (
    <AskProvider
      documentId={documentId}
      bookTitle={bookTitle}
      currentUnitIndex={currentUnitIndex}
      currentUnitLabel={currentUnitLabel}
      onOpenAiSettings={() => setAiSettingsOpen(true)}
    >
      <AskPanel isImmersive={isImmersive} />
      <AiSettingsSheet
        isOpen={aiSettingsOpen}
        onClose={() => setAiSettingsOpen(false)}
      />
    </AskProvider>
  )
}
