import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from '../src/rag/ui/markdown.ts'

test('Markdown: parses headings, lists, code blocks, quotes, bold/italic, and citations', () => {
  const md = [
    '## Summary',
    '',
    'Mr. Darcy is **proud** and *reserved* [1][2].',
    '',
    '- Point one [1]',
    '- Point two',
    '',
    '> "I could easily forgive his pride."',
    '',
    '```ts',
    'const x = 1',
    '```',
  ].join('\n')

  const blocks = parseMarkdownBlocks(md)
  assert.equal(blocks[0].type, 'heading')
  assert.equal(blocks[1].type, 'paragraph')
  assert.equal(blocks[2].type, 'list')
  assert.equal(blocks[3].type, 'blockquote')
  assert.equal(blocks[4].type, 'code')
  assert.equal(blocks[4].lang, 'ts')
  assert.equal(blocks[4].value, 'const x = 1')

  const paraChildren = blocks[1].children
  assert.ok(paraChildren.some((n) => n.type === 'bold'))
  assert.ok(paraChildren.some((n) => n.type === 'italic'))
  assert.equal(
    paraChildren.filter((n) => n.type === 'citation').map((n) => n.n).join(','),
    '1,2',
  )
})

test('Markdown: rejects unsafe javascript: links and handles streaming partial input', () => {
  const nodes = parseInlineMarkdown('[click me](javascript:alert(1)) [ok](https://example.com)')
  assert.ok(!nodes.some((n) => n.type === 'link' && n.href.startsWith('javascript:')))
  assert.ok(nodes.some((n) => n.type === 'link' && n.href === 'https://example.com'))

  // Streaming partial `[1` at end is held back until `]` arrives
  const partial = parseInlineMarkdown('Elizabeth walked [1', { streaming: true })
  assert.ok(!partial.some((n) => n.type === 'citation'))
  assert.equal(partial.map((n) => (n.type === 'text' ? n.value : '')).join(''), 'Elizabeth walked ')

  // Unclosed code fence during streaming still parses cleanly as a code block
  const streamingBlocks = parseMarkdownBlocks('```json\n{"a": 1', { streaming: true })
  assert.equal(streamingBlocks[0].type, 'code')
  assert.equal(streamingBlocks[0].value, '{"a": 1')
})
