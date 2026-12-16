/**
 * Pure text normalization helpers for document ingestion.
 * Normative rules: DOCUMENT_INGESTION.md §4.
 */

const SOFT_HYPHEN_AND_ZERO_WIDTH = /[\u00AD\u200B-\u200D\uFEFF\u2060]/g
const INLINE_FOOTNOTE_MARKER = /(?<=\p{L})(?:\[\d{1,3}\]|[¹²³⁰-⁹]+)/gu
const SCENE_BREAK_PATTERN = /^(?:[*•~·—–\-_]\s*){3,}$/

export function isSceneBreakText(raw: string): boolean {
  const cleaned = raw
    .normalize('NFC')
    .replace(SOFT_HYPHEN_AND_ZERO_WIDTH, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return false
  if (cleaned === '⁂') return true
  return SCENE_BREAK_PATTERN.test(cleaned)
}

/**
 * Normalizes prose/heading/list/quote/table text while preserving original quotes.
 */
export function normalizeBlockText(raw: string): string {
  if (!raw) return ''
  let text = raw.normalize('NFC')
  text = text.replace(SOFT_HYPHEN_AND_ZERO_WIDTH, '')
  text = text.replace(INLINE_FOOTNOTE_MARKER, '')
  text = text.replace(/[\u00A0\s]+/g, ' ').trim()
  if (isSceneBreakText(text)) {
    return '⁂'
  }
  return text
}

/**
 * Normalizes code blocks: preserves newlines, converts tabs to 2 spaces,
 * and trims trailing whitespace per line.
 */
export function normalizeCodeText(raw: string): string {
  if (!raw) return ''
  return raw
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\t/g, '  ').replace(/[ \u00A0]+$/g, ''))
    .join('\n')
    .replace(/^\n+|\n+$/g, '')
}

/**
 * Normalizes quotes/apostrophes for search tokenization without altering stored text.
 */
export function normalizeForSearch(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
}
