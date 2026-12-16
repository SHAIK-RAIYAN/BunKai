/**
 * Pure, safe Markdown AST parser for BunKai Ask answers.
 * Zero dangerouslySetInnerHTML; blocks unsafe URL schemes; handles streaming partial input
 * (e.g. unclosed code fences and incomplete `[1` citation markers).
 * Normative rules: SECURITY_AND_PRIVACY.md §5 & RETRIEVAL_AND_GENERATION.md §6.1.
 */

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'bold'; children: InlineNode[] }
  | { type: 'italic'; children: InlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'link'; label: string; href: string }
  | { type: 'citation'; n: number }

export type BlockNode =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'list'; ordered: boolean; items: InlineNode[][] }
  | { type: 'blockquote'; children: BlockNode[] }
  | { type: 'code'; lang?: string; value: string }

function isSafeUrl(href: string): boolean {
  const trimmed = href.trim()
  return /^https?:\/\/\S+$/i.test(trimmed)
}

export function parseInlineMarkdown(
  input: string,
  options: { streaming?: boolean } = {},
): InlineNode[] {
  const nodes: InlineNode[] = []
  let i = 0

  const pushText = (val: string) => {
    if (!val) return
    const prev = nodes[nodes.length - 1]
    if (prev && prev.type === 'text') {
      prev.value += val
    } else {
      nodes.push({ type: 'text', value: val })
    }
  }

  while (i < input.length) {
    // Streaming guard: hold back an incomplete `[1` at the very end until `]` arrives
    if (options.streaming && input[i] === '[') {
      const rest = input.slice(i)
      if (/^\[\d{1,2}(?:\s*[,;]\s*\d{0,2})*$/.test(rest)) {
        break
      }
    }

    // Inline code `...`
    if (input[i] === '`') {
      const end = input.indexOf('`', i + 1)
      if (end !== -1) {
        nodes.push({ type: 'code', value: input.slice(i + 1, end) })
        i = end + 1
        continue
      }
    }

    // Citation markers [1] or [1, 2]
    if (input[i] === '[') {
      const citeMatch = input.slice(i).match(/^\[(\d{1,2}(?:\s*[,;]\s*\d{1,2})*)\]/)
      if (citeMatch) {
        const nums = citeMatch[1]
          .split(/[,;]/)
          .map((s) => Number.parseInt(s.trim(), 10))
          .filter((n) => n >= 1)
        for (const n of nums) {
          nodes.push({ type: 'citation', n })
        }
        i += citeMatch[0].length
        continue
      }

      // Link [label](href)
      const linkMatch = input.slice(i).match(/^\[([^\]]+)\]\(([^)]+)\)/)
      if (linkMatch) {
        const [, label, href] = linkMatch
        if (isSafeUrl(href)) {
          nodes.push({ type: 'link', label, href: href.trim() })
        } else {
          pushText(label)
        }
        i += linkMatch[0].length
        continue
      }
    }

    // Bold **...**
    if (input[i] === '*' && input[i + 1] === '*') {
      const end = input.indexOf('**', i + 2)
      if (end !== -1) {
        nodes.push({
          type: 'bold',
          children: parseInlineMarkdown(input.slice(i + 2, end), options),
        })
        i = end + 2
        continue
      }
    }

    // Italic *...* or _..._
    if (input[i] === '*' || input[i] === '_') {
      const delim = input[i]
      const end = input.indexOf(delim, i + 1)
      if (end !== -1 && end > i + 1) {
        nodes.push({
          type: 'italic',
          children: parseInlineMarkdown(input.slice(i + 1, end), options),
        })
        i = end + 1
        continue
      }
    }

    pushText(input[i])
    i++
  }

  return nodes
}

export function parseMarkdownBlocks(
  markdown: string,
  options: { streaming?: boolean } = {},
): BlockNode[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const blocks: BlockNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (!line.trim()) {
      i++
      continue
    }

    // Fenced code block ```
    const fenceMatch = line.match(/^```([A-Za-z0-9_-]+)?\s*$/)
    if (fenceMatch) {
      const lang = fenceMatch[1]
      const codeLines: string[] = []
      i++
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i])
        i++
      }
      if (i < lines.length && /^```\s*$/.test(lines[i])) {
        i++
      }
      blocks.push({
        type: 'code',
        lang,
        value: codeLines.join('\n'),
      })
      continue
    }

    // Heading #..####
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/)
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4
      blocks.push({
        type: 'heading',
        level,
        children: parseInlineMarkdown(headingMatch[2].trim(), options),
      })
      i++
      continue
    }

    // Blockquote >
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      blocks.push({
        type: 'blockquote',
        children: parseMarkdownBlocks(quoteLines.join('\n'), options),
      })
      continue
    }

    // Unordered list (- or *)
    if (/^\s*[-*]\s+/.test(line)) {
      const items: InlineNode[][] = []
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*[-*]\s+/, '')
        items.push(parseInlineMarkdown(text, options))
        i++
      }
      blocks.push({ type: 'list', ordered: false, items })
      continue
    }

    // Ordered list (1. )
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: InlineNode[][] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, '')
        items.push(parseInlineMarkdown(text, options))
        i++
      }
      blocks.push({ type: 'list', ordered: true, items })
      continue
    }

    // Paragraph: collect contiguous non-blank, non-block lines
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^```/.test(lines[i]) &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i])
      i++
    }
    blocks.push({
      type: 'paragraph',
      children: parseInlineMarkdown(paraLines.join(' '), options),
    })
  }

  return blocks
}
