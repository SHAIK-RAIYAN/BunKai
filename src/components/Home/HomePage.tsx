import { useEffect } from 'react'
import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useTheme } from '../../context/ThemeContext'
import { HomeHeader } from './HomeHeader'
import { HeroSection } from './HeroSection'
import { DualEngineShowcase } from './DualEngineShowcase'
import { AtmosphereSection } from './AtmosphereSection'
import { InteractiveLibraryPreview } from './InteractiveLibraryPreview'
import { PhilosophyManifesto } from './PhilosophyManifesto'
import { TechnicalSpecs } from './TechnicalSpecs'
import { HomeFooter } from './HomeFooter'

gsap.registerPlugin(ScrollTrigger)

export interface HomePageProps {
  onOpenLibrary: () => void
  onImportDocument?: (file: File) => void
}

export function HomePage({ onOpenLibrary, onImportDocument }: HomePageProps) {
  const { currentTheme } = useTheme()
  const isLight = currentTheme === 'light'

  // Initialize Lenis smooth scroll and bridge to GSAP ScrollTrigger
  useEffect(() => {
    // Check user reduced motion preference
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) return

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      smoothWheel: true,
    })

    lenis.on('scroll', ScrollTrigger.update)

    const tickerCallback = (time: number) => {
      lenis.raf(time * 1000)
    }

    gsap.ticker.add(tickerCallback)
    gsap.ticker.lagSmoothing(0)

    // ScrollTrigger refresh to sync heights
    ScrollTrigger.refresh()

    return () => {
      gsap.ticker.remove(tickerCallback)
      lenis.destroy()
    }
  }, [])

  return (
    <div
      className={`min-h-screen w-full relative overflow-x-hidden selection:bg-neutral-800 selection:text-white transition-colors duration-300 ${
        isLight ? 'bg-neutral-50 text-neutral-900' : 'bg-black text-neutral-100'
      }`}
      style={{
        // Strict monochrome styling
        backgroundColor: isLight ? '#fafafa' : '#000000',
      }}
    >
      {/* Fixed Navigation Header */}
      <HomeHeader onOpenLibrary={onOpenLibrary} />

      {/* Main Content Arc */}
      <main className="w-full relative z-10 flex flex-col">
        {/* 1. Hero with Classical Fresco Strip Reveal */}
        <HeroSection
          onOpenLibrary={onOpenLibrary}
          onImportDocument={onImportDocument}
        />

        {/* 2. Dual Engine Architectural Deep Dive */}
        <DualEngineShowcase />

        {/* 3. Midnight Reading & Noir Strip Reveal */}
        <AtmosphereSection />

        {/* 4. 3D Tactile Books & Live Theme Catalog */}
        <InteractiveLibraryPreview onOpenLibrary={onOpenLibrary} />

        {/* 5. Philosophy Manifesto & Adaline Serene Landscape Strip Reveal */}
        <PhilosophyManifesto />

        {/* 6. High-Precision Engineering Spec Sheet */}
        <TechnicalSpecs />
      </main>

      {/* 7. Monumental Footer with Faded BUNKAI Sculpture */}
      <HomeFooter onOpenLibrary={onOpenLibrary} />
    </div>
  )
}

