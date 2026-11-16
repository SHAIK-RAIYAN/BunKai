import { WordHelper, type AutoScrollControlProps } from '../ChatBot/WordHelper'

export type AutoScrollHudProps = AutoScrollControlProps

/**
 * Unified Reader Companion HUD:
 * Keeps the compact Auto-Scroll button and Word Helper launcher side by side in one component.
 */
export function AutoScrollHud({
  isPlaying,
  speed,
  onToggle,
  onSpeedChange,
}: AutoScrollHudProps) {
  return (
    <WordHelper
      autoScroll={{
        isPlaying,
        speed,
        onToggle,
        onSpeedChange,
      }}
    />
  )
}
