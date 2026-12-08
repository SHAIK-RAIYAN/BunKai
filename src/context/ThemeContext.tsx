import { createContext, useContext, useState, useEffect, type ReactNode } from 'react'
import type {
  ThemeMode,
  EpubReadingMode,
  PdfAppearanceMode,
  PdfImageTreatment,
  ReaderSettings,
} from '../types'

interface ThemeContextType extends ReaderSettings {
  setCurrentTheme: (theme: ThemeMode) => void
  setFontSize: (size: number) => void
  setFontFamily: (font: string) => void
  setLineHeight: (height: number) => void
  setEpubReadingMode: (mode: EpubReadingMode) => void
  setPdfAppearanceMode: (mode: PdfAppearanceMode) => void
  setPdfImageTreatment: (treatment: PdfImageTreatment) => void
  setAutoScrollSpeed: (speed: number) => void
  currentTheme: ThemeMode // Backwards compatibility alias
}

const ThemeContext = createContext<ThemeContextType | null>(null)

const SETTINGS_KEY = 'bunkai_settings'

const DEFAULT_SETTINGS: ReaderSettings = {
  theme: 'oled',
  fontSize: 100,
  fontFamily: 'Helvetica',
  lineHeight: 1.5,
  epubReadingMode: 'paginated',
  pdfAppearanceMode: 'oled',
  pdfImageTreatment: 'preserve',
  autoScrollSpeed: 45,
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<ReaderSettings>(() => {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS
    try {
      const stored = localStorage.getItem(SETTINGS_KEY)
      return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : DEFAULT_SETTINGS
    } catch {
      return DEFAULT_SETTINGS
    }
  })

  // Persist settings changes
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch (error) {
      console.error('Failed to save settings:', error)
    }
  }, [settings])

  // Apply CSS Variables globally
  useEffect(() => {
    const root = document.documentElement
    const body = document.body
    const rootElement = document.getElementById('root')

    let bgColor: string
    let textColor: string
    let textMuted: string
    let textFaint: string
    let borderColor: string
    let surfaceCard: string
    let surfaceRaised: string
    let ctaBg: string
    let ctaText: string
    let headerBg: string
    let scrollbarThumb: string
    let scrollbarThumbHover: string

    switch (settings.theme) {
      case 'oled':
        bgColor = '#000000'
        textColor = '#f4f4f5'
        textMuted = '#a1a1aa'
        textFaint = '#52525b'
        borderColor = 'rgba(255, 255, 255, 0.08)'
        surfaceCard = 'rgba(255, 255, 255, 0.03)'
        surfaceRaised = '#0d0d0e'
        ctaBg = '#ffffff'
        ctaText = '#000000'
        headerBg = 'rgba(0, 0, 0, 0.85)'
        scrollbarThumb = '#27272a'
        scrollbarThumbHover = '#3f3f46'
        break
      case 'dark':
        bgColor = '#0c0c0e'
        textColor = '#f4f4f5'
        textMuted = '#a1a1aa'
        textFaint = '#52525b'
        borderColor = 'rgba(255, 255, 255, 0.09)'
        surfaceCard = 'rgba(255, 255, 255, 0.04)'
        surfaceRaised = '#18181b'
        ctaBg = '#ffffff'
        ctaText = '#09090b'
        headerBg = 'rgba(12, 12, 14, 0.85)'
        scrollbarThumb = '#3f3f46'
        scrollbarThumbHover = '#52525b'
        break
      case 'light':
        bgColor = '#fafafa'
        textColor = '#09090b'
        textMuted = '#52525b'
        textFaint = '#a1a1aa'
        borderColor = 'rgba(0, 0, 0, 0.08)'
        surfaceCard = 'rgba(0, 0, 0, 0.02)'
        surfaceRaised = '#ffffff'
        ctaBg = '#09090b'
        ctaText = '#ffffff'
        headerBg = 'rgba(250, 250, 250, 0.88)'
        scrollbarThumb = '#d4d4d8'
        scrollbarThumbHover = '#a1a1aa'
        break
    }

    root.style.setProperty('--bg-primary', bgColor)
    root.style.setProperty('--text-primary', textColor)
    root.style.setProperty('--text-muted', textMuted)
    root.style.setProperty('--text-faint', textFaint)
    root.style.setProperty('--border-color', borderColor)
    root.style.setProperty('--surface-card', surfaceCard)
    root.style.setProperty('--surface-raised', surfaceRaised)
    root.style.setProperty('--cta-bg', ctaBg)
    root.style.setProperty('--cta-text', ctaText)
    root.style.setProperty('--header-bg', headerBg)
    root.style.setProperty('--scrollbar-thumb', scrollbarThumb)
    root.style.setProperty('--scrollbar-thumb-hover', scrollbarThumbHover)

    body.style.backgroundColor = bgColor
    if (rootElement) {
      rootElement.style.backgroundColor = bgColor
    }

    root.setAttribute('data-theme', settings.theme)
  }, [settings.theme])

  const updateSetting = <K extends keyof ReaderSettings>(key: K, value: ReaderSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }))
  }

  return (
    <ThemeContext.Provider
      value={{
        ...settings,
        currentTheme: settings.theme,
        setCurrentTheme: (t) => updateSetting('theme', t),
        setFontSize: (s) => updateSetting('fontSize', s),
        setFontFamily: (f) => updateSetting('fontFamily', f),
        setLineHeight: (l) => updateSetting('lineHeight', l),
        setEpubReadingMode: (m) => updateSetting('epubReadingMode', m),
        setPdfAppearanceMode: (m) => updateSetting('pdfAppearanceMode', m),
        setPdfImageTreatment: (t) => updateSetting('pdfImageTreatment', t),
        setAutoScrollSpeed: (s) => updateSetting('autoScrollSpeed', s),
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used within a ThemeProvider')
  return context
}
