export type AskTheme = 'oled' | 'dark' | 'light'

export function getAskSurfaceClasses(theme: AskTheme) {
  const isOled = theme === 'oled'
  const isLight = theme === 'light'

  return {
    isOled,
    isLight,
    panel: isOled
      ? 'bg-black border-white/12 text-zinc-100 shadow-[0_16px_48px_rgba(0,0,0,0.92)]'
      : isLight
        ? 'bg-white border-zinc-200/90 text-zinc-900 shadow-[0_14px_40px_rgba(0,0,0,0.08)]'
        : 'bg-zinc-950 border-zinc-800/90 text-zinc-100 shadow-[0_16px_48px_rgba(0,0,0,0.65)]',
    popover: isOled
      ? 'bg-zinc-950 border-white/15 text-zinc-100 shadow-[0_12px_32px_rgba(0,0,0,0.9)]'
      : isLight
        ? 'bg-white border-zinc-200 text-zinc-900 shadow-[0_10px_28px_rgba(0,0,0,0.09)]'
        : 'bg-zinc-900 border-zinc-800 text-zinc-100 shadow-[0_12px_32px_rgba(0,0,0,0.55)]',
    strip: isLight
      ? 'border-zinc-200/80 bg-zinc-50/40'
      : 'border-white/[0.08] bg-white/[0.015]',
    border: isLight ? 'border-zinc-200/80' : 'border-white/[0.08]',
    card: isLight
      ? 'bg-zinc-50/80 border-zinc-200/85'
      : 'bg-white/[0.025] border-white/[0.08]',
    cardHover: isLight
      ? 'hover:bg-zinc-100/90 hover:border-zinc-300'
      : 'hover:bg-white/[0.055] hover:border-white/15',
    inputShell: isLight
      ? 'bg-zinc-50/75 border-zinc-200/90 focus-within:bg-white focus-within:border-zinc-400'
      : 'bg-white/[0.03] border-white/12 focus-within:border-white/30',
    primaryBtn: isLight
      ? 'bg-zinc-900 text-white hover:bg-black'
      : 'bg-white text-zinc-950 hover:bg-zinc-200',
    pillSelected: isLight
      ? 'bg-zinc-900 text-white'
      : 'bg-white/18 text-white',
    pillIdle: isLight
      ? 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200/80'
      : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.11]',
    rowHover: isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.06]',
    muted: isLight ? 'text-zinc-500' : 'text-zinc-400',
    faint: isLight ? 'text-zinc-400' : 'text-zinc-500',
  }
}
