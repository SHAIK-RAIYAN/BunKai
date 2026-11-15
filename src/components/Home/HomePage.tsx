import { useEffect } from 'react'
import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { HomeHeader } from './HomeHeader'
import { HeroSection } from './HeroSection'
import { DualEngineShowcase } from './DualEngineShowcase'
import { AtmosphereSection } from './AtmosphereSection'
import { InteractiveLibraryPreview } from './InteractiveLibraryPreview'
import { PhilosophyManifesto } from './PhilosophyManifesto'
import { FAQSection } from './FAQSection'
import { HomeFooter } from './HomeFooter'

gsap.registerPlugin(ScrollTrigger)

export interface HomePageProps {
  onOpenLibrary: () => void
  onImportDocument?: (file: File) => void
}

export function HomePage({ onOpenLibrary, onImportDocument }: HomePageProps) {
  // Initialize Lenis smooth scroll and bridge to GSAP ScrollTrigger
  useEffect(() => {
    // Respect user reduced motion preference
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) return

    const lenis = new Lenis({
      duration: 1.05,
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

    // Recalculate ScrollTrigger on mount & images load
    const refreshTimer = setTimeout(() => {
      ScrollTrigger.refresh()
    }, 150)

    return () => {
      clearTimeout(refreshTimer)
      gsap.ticker.remove(tickerCallback)
      lenis.destroy()
      ScrollTrigger.getAll().forEach((st) => st.kill())
    }
  }, [])

  return (
    <div
      className="min-h-screen w-full relative overflow-x-hidden font-sans transition-colors duration-200"
      style={{
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Navigation Header */}
      <HomeHeader onOpenLibrary={onOpenLibrary} />

      {/* Main Narrative Sections */}
      <main className="relative z-10 flex w-full flex-col">
        {/* 1. Hero with Classical Fresco Strip Reveal */}
        <HeroSection
          onOpenLibrary={onOpenLibrary}
          onImportDocument={onImportDocument}
        />

        {/* 2. Dual Engine Architectural Comparison */}
        <DualEngineShowcase />

        {/* 3. Midnight Reading & Noir Visual Strip Reveal */}
        <AtmosphereSection />

        {/* 4. Tactile Editorial Book Exemplars */}
        <InteractiveLibraryPreview onOpenLibrary={onOpenLibrary} />

        {/* 5. Anti-Cloud Principle & Full-Width Starry Night Solitary Figure with Text Inside */}
        <PhilosophyManifesto />

        {/* 6. Comprehensive Reader FAQ Accordion */}
        <FAQSection />
      </main>

      {/* 7. Monumental Footer with Faded BUNKAI Typographic Sculpture & CTA */}
      <HomeFooter onOpenLibrary={onOpenLibrary} />
    </div>
  )
}
