export type AskTheme = 'oled' | 'dark' | 'light'

export function getAskSurfaceClasses(theme: AskTheme) {
  const isOled = theme === 'oled'
  const isLight = theme === 'light'

  return {
    isOled,
    isLight,
    panel: isOled
      ? 'bg-black/95 border-white/15 text-zinc-100 shadow-[0_20px_50px_rgba(0,0,0,0.9)]'
      : isLight
        ? 'bg-white/95 border-zinc-200 text-zinc-900 shadow-2xl'
        : 'bg-zinc-950/95 border-zinc-800 text-zinc-100 shadow-2xl',
    strip: isLight
      ? 'border-zinc-200 bg-zinc-50/50'
      : 'border-white/10 bg-white/[0.02]',
    border: isLight ? 'border-zinc-200' : 'border-white/10',
    card: isLight
      ? 'bg-zinc-50 border-zinc-200'
      : 'bg-white/[0.03] border-white/10',
    cardHover: isLight
      ? 'hover:bg-zinc-100 hover:border-zinc-300'
      : 'hover:bg-white/[0.07] hover:border-white/20',
    inputShell: isLight
      ? 'bg-white border-zinc-300 focus-within:border-zinc-900'
      : 'bg-black/50 border-white/15 focus-within:border-white/40',
    primaryBtn: isLight
      ? 'bg-zinc-900 text-white hover:bg-black'
      : 'bg-white text-zinc-950 hover:bg-zinc-200',
    pillSelected: isLight
      ? 'bg-zinc-900 text-white'
      : 'bg-white/20 text-white',
    pillIdle: isLight
      ? 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
      : 'bg-white/5 text-zinc-300 hover:bg-white/10',
    rowHover: isLight ? 'hover:bg-zinc-100' : 'hover:bg-white/[0.05]',
  }
}
