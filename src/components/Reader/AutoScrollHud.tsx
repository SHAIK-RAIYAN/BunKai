import type { ReactNode } from 'react'
import { WordHelper, type AutoScrollControlProps } from '../ChatBot/WordHelper'

export interface AutoScrollHudProps extends AutoScrollControlProps {
  extraLaunchers?: ReactNode
}

/**
 * Unified Reader Companion HUD:
 * Keeps the compact Auto-Scroll button and Word Helper launcher side by side in one component.
 */
export function AutoScrollHud({
  isPlaying,
  speed,
  onToggle,
  onSpeedChange,
  extraLaunchers,
}: AutoScrollHudProps) {
  return (
    <WordHelper
      autoScroll={{
        isPlaying,
        speed,
        onToggle,
        onSpeedChange,
      }}
      extraLaunchers={extraLaunchers}
    />
  )
}
