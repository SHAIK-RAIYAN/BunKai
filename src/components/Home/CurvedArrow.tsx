
import { useId } from 'react'
import { motion, useReducedMotion } from 'motion/react'

export interface CurvedArrowProps {
  label: string
  direction?: 'down-right' | 'up-right' | 'down-left' | 'up-left'
  className?: string

  /** @deprecated Retained for compatibility with existing usages. */
  badge?: string

  /** @deprecated Retained for compatibility with existing usages. */
  sublabel?: string
}

const ARROW_PATHS: Record<NonNullable<CurvedArrowProps['direction']>, string> = {
  'down-right':
    'M 8 9 C 30 7, 53 16, 73 39 S 96 74, 109 88',

  'up-right':
    'M 8 91 C 30 93, 53 84, 73 61 S 96 26, 109 12',

  'down-left':
    'M 112 9 C 90 7, 67 16, 47 39 S 24 74, 11 88',

  'up-left':
    'M 112 91 C 90 93, 67 84, 47 61 S 24 26, 11 12',
}

export function CurvedArrow({
  label,
  direction = 'down-right',
  className = '',
}: CurvedArrowProps) {
  const generatedId = useId()
  const markerId = `bunkai-arrow-${generatedId.replace(/:/g, '')}`

  const prefersReducedMotion = useReducedMotion()

  const labelAbove =
    direction === 'down-right' || direction === 'down-left'

  const pointsLeft = direction.endsWith('left')

  const alignment = pointsLeft ? 'items-end' : 'items-start'
  const textAlignment = pointsLeft ? 'text-right' : 'text-left'

  const path = ARROW_PATHS[direction]

  return (
    <motion.div
      role="note"
      aria-label={label}
      initial={
        prefersReducedMotion
          ? { opacity: 1, y: 0 }
          : { opacity: 0, y: labelAbove ? 7 : -7 }
      }
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.5 }}
      transition={{
        duration: prefersReducedMotion ? 0 : 0.55,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={`
        pointer-events-none
        flex w-fit max-w-[180px]
        flex-col gap-1
        text-[var(--text-secondary)]
        ${alignment}
        ${className}
      `}
    >
      {labelAbove && (
        <p
          className={`
            max-w-[180px]
            font-serif text-[11px] sm:text-xs
            italic leading-relaxed
            tracking-[0.01em]
            opacity-90
            ${textAlignment}
          `}
        >
          {label}
        </p>
      )}

      <motion.svg
        viewBox="0 0 120 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="
          block h-auto w-[76px]
          overflow-visible
          sm:w-[92px]
        "
      >
        <defs>
          <marker
            id={markerId}
            viewBox="0 0 12 12"
            markerWidth="10"
            markerHeight="10"
            refX="10"
            refY="6"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <path
              d="M 2 2 L 10 6 L 2 10"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </marker>
        </defs>

        <motion.path
          d={path}
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="1"
          pathLength="1"
          vectorEffect="non-scaling-stroke"
          markerEnd={`url(#${markerId})`}
          initial={{
            pathLength: prefersReducedMotion ? 1 : 0,
            opacity: prefersReducedMotion ? 0.8 : 0,
          }}
          whileInView={{
            pathLength: 1,
            opacity: 0.85,
          }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{
            pathLength: {
              duration: prefersReducedMotion ? 0 : 0.85,
              delay: prefersReducedMotion ? 0 : 0.12,
              ease: [0.22, 1, 0.36, 1],
            },
            opacity: {
              duration: prefersReducedMotion ? 0 : 0.3,
            },
          }}
        />
      </motion.svg>

      {!labelAbove && (
        <p
          className={`
            max-w-[180px]
            font-serif text-[11px] sm:text-xs
            italic leading-relaxed
            tracking-[0.01em]
            opacity-90
            ${textAlignment}
          `}
        >
          {label}
        </p>
      )}
    </motion.div>
  )
}
