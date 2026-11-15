import { motion } from 'motion/react'

export interface CurvedArrowProps {
  label: string
  sublabel?: string
  direction?: 'down-right' | 'up-right' | 'down-left' | 'up-left'
  className?: string
  badge?: string
}

export function CurvedArrow({
  label,
  sublabel,
  direction = 'down-right',
  className = '',
  badge,
}: CurvedArrowProps) {
  // SVG paths for different curving trajectories
  const pathConfig = {
    'down-right': {
      d: 'M 10 10 Q 50 15, 65 55 T 85 90',
      markerX: 85,
      markerY: 90,
      width: 100,
      height: 100,
      textPos: 'top-left',
    },
    'up-right': {
      d: 'M 10 90 Q 40 85, 60 50 T 85 10',
      markerX: 85,
      markerY: 10,
      width: 100,
      height: 100,
      textPos: 'bottom-left',
    },
    'down-left': {
      d: 'M 90 10 Q 50 15, 35 55 T 15 90',
      markerX: 15,
      markerY: 90,
      width: 100,
      height: 100,
      textPos: 'top-right',
    },
    'up-left': {
      d: 'M 90 90 Q 60 85, 40 50 T 15 10',
      markerX: 15,
      markerY: 10,
      width: 100,
      height: 100,
      textPos: 'bottom-right',
    },
  }[direction]

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
      className={`pointer-events-none select-none flex flex-col z-20 ${className}`}
    >
      <div className="flex flex-col gap-1 max-w-[220px]">
        {badge && (
          <span className="inline-flex items-center gap-1.5 self-start px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-widest bg-neutral-800/80 text-neutral-300 border border-neutral-700/60 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-pulse" />
            {badge}
          </span>
        )}
        <p className="text-xs font-medium tracking-tight text-neutral-200 dark:text-neutral-200 leading-snug">
          {label}
        </p>
        {sublabel && (
          <p className="text-[11px] font-mono text-neutral-400 leading-tight">
            {sublabel}
          </p>
        )}
      </div>

      {/* Hand-crafted Organic SVG Curve */}
      <svg
        className="w-20 h-16 text-neutral-400/80 dark:text-neutral-500/80 my-1 overflow-visible"
        viewBox={`0 0 ${pathConfig.width} ${pathConfig.height}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <marker
            id={`arrow-head-${direction}`}
            markerWidth="6"
            markerHeight="6"
            refX="4"
            refY="3"
            orient="auto"
          >
            <path d="M 0 0 L 6 3 L 0 6 z" fill="currentColor" />
          </marker>
        </defs>

        {/* Shadow blur line */}
        <path
          d={pathConfig.d}
          stroke="rgba(0, 0, 0, 0.4)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="3 3"
        />

        {/* Main curved filament line */}
        <path
          d={pathConfig.d}
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeDasharray="4 3"
          markerEnd={`url(#arrow-head-${direction})`}
        />
      </svg>
    </motion.div>
  )
}

