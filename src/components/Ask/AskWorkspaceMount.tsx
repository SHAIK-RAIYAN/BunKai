import { AskPanel } from './AskPanel'
import { AskProvider } from './AskProvider'

interface AskWorkspaceMountProps {
  documentId: string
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
  return (
    <AskProvider
      documentId={documentId}
      bookTitle={bookTitle}
      currentUnitIndex={currentUnitIndex}
      currentUnitLabel={currentUnitLabel}
    >
      <AskPanel isImmersive={isImmersive} />
    </AskProvider>
  )
}
