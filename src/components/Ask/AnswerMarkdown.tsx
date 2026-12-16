import type { ReactNode } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { Citation } from '../../rag/types'
import {
  parseMarkdownBlocks,
  type BlockNode,
  type InlineNode,
} from '../../rag/ui/markdown'
import { CitationChip } from './CitationChip'
import { getAskSurfaceClasses } from './themeTokens'

interface AnswerMarkdownProps {
  text: string
  streaming?: boolean
  citations?: Citation[]
  onNavigateCitation?: (citation: Citation) => void
}

function renderInlines(
  nodes: InlineNode[],
  citationsByN: Map<number, Citation>,
  onNavigateCitation?: (citation: Citation) => void,
  keyPrefix = 'in',
): ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`
    switch (node.type) {
      case 'text':
        return <span key={key}>{node.value}</span>
      case 'bold':
        return (
          <strong key={key} className="font-semibold">
            {renderInlines(node.children, citationsByN, onNavigateCitation, key)}
          </strong>
        )
      case 'italic':
        return (
          <em key={key} className="italic">
            {renderInlines(node.children, citationsByN, onNavigateCitation, key)}
          </em>
        )
      case 'code':
        return (
          <code
            key={key}
            className="px-1 py-0.5 rounded text-[12px] font-mono bg-current/[0.08]"
          >
            {node.value}
          </code>
        )
      case 'link':
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 opacity-90 hover:opacity-100"
          >
            {node.label}
          </a>
        )
      case 'citation':
        return (
          <CitationChip
            key={key}
            n={node.n}
            citation={citationsByN.get(node.n)}
            onNavigate={onNavigateCitation}
          />
        )
    }
  })
}

export function AnswerMarkdown({
  text,
  streaming = false,
  citations = [],
  onNavigateCitation,
}: AnswerMarkdownProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  const citationsByN = new Map<number, Citation>()
  for (const c of citations) citationsByN.set(c.n, c)

  const blocks = parseMarkdownBlocks(text, { streaming })

  const renderBlock = (block: BlockNode, idx: number, isLast: boolean): ReactNode => {
    const caret =
      streaming && isLast ? (
        <span
          className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-current animate-pulse"
          aria-hidden="true"
        />
      ) : null

    switch (block.type) {
      case 'heading':
        return (
          <h4 key={idx} className="text-[14px] font-semibold tracking-[-0.01em] mt-3 mb-1">
            {renderInlines(block.children, citationsByN, onNavigateCitation, `h-${idx}`)}
            {caret}
          </h4>
        )
      case 'paragraph':
        return (
          <p key={idx} className="text-[14.5px] sm:text-[13.5px] leading-[1.65]">
            {renderInlines(block.children, citationsByN, onNavigateCitation, `p-${idx}`)}
            {caret}
          </p>
        )
      case 'list': {
        const Tag = block.ordered ? 'ol' : 'ul'
        return (
          <Tag
            key={idx}
            className={`text-[14.5px] sm:text-[13.5px] leading-[1.65] pl-4 space-y-1.5 ${
              block.ordered ? 'list-decimal' : 'list-disc'
            }`}
          >
            {block.items.map((item, j) => (
              <li key={j}>
                {renderInlines(item, citationsByN, onNavigateCitation, `li-${idx}-${j}`)}
                {j === block.items.length - 1 ? caret : null}
              </li>
            ))}
          </Tag>
        )
      }
      case 'blockquote':
        return (
          <blockquote
            key={idx}
            className={`border-l-2 border-current/20 pl-3 font-serif italic text-[13.5px] leading-relaxed space-y-1.5 ${s.muted}`}
          >
            {block.children.map((child, j) =>
              renderBlock(child, j, isLast && j === block.children.length - 1),
            )}
          </blockquote>
        )
      case 'code':
        return (
          <pre
            key={idx}
            className={`p-3 rounded-lg border text-[12px] font-mono overflow-x-auto ${s.card}`}
          >
            <code>{block.value}</code>
            {caret}
          </pre>
        )
    }
  }

  return (
    <div className="space-y-2.5">
      {blocks.length === 0 && streaming ? (
        <span
          className="inline-block w-1.5 h-3.5 bg-current animate-pulse"
          aria-hidden="true"
        />
      ) : (
        blocks.map((b, i) => renderBlock(b, i, i === blocks.length - 1))
      )}
    </div>
  )
}
