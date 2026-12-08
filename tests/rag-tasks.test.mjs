import test from 'node:test'
import assert from 'node:assert/strict'
import { remapLocalCitations } from '../src/rag/tasks/summarize.ts'
import {
  exportStudySetCsv,
  exportStudySetMarkdown,
  extractAndValidateStudySet,
} from '../src/rag/tasks/studySet.ts'
import { detectCompareSubjects } from '../src/rag/tasks/compare.ts'

test('Tasks: remapLocalCitations maps local [n] numbers to global source IDs', () => {
  const map = new Map([
    [1, 4],
    [2, 7],
  ])
  assert.equal(
    remapLocalCitations('Point A [1] and Point B [1, 2].', map),
    'Point A [4] and Point B [4][7].',
  )
})

test('Tasks: studySet JSON validation drops out-of-range sources and exports Markdown/CSV', () => {
  const raw = `Here is the JSON:\n\`\`\`json\n${JSON.stringify({
    keyTerms: [
      { term: 'Mitosis', definition: 'Cell division', source: 1 },
      { term: 'Bad', definition: 'Out of range', source: 99 },
    ],
    flashcards: [
      { q: 'What is mitosis?', a: 'Cell division, "part 1"', source: 1 },
      { q: 'Where does it occur?', a: 'Eukaryotic cells', source: 2 },
    ],
    quiz: [
      {
        question: 'Which phase aligns chromosomes?',
        options: ['Prophase', 'Metaphase'],
        answerIndex: 1,
        explanation: 'Metaphase plate',
        source: 2,
      },
    ],
  })}\n\`\`\``

  const validated = extractAndValidateStudySet(raw, 3)
  assert.ok(validated)
  assert.equal(validated.keyTerms.length, 1)
  assert.equal(validated.flashcards.length, 2)
  assert.equal(validated.quiz.length, 1)

  const md = exportStudySetMarkdown('Chapter 4', validated)
  assert.ok(md.includes('## Key terms'))
  assert.ok(md.includes('## Flashcards'))
  assert.ok(md.includes('## Quiz'))

  const csv = exportStudySetCsv(validated)
  assert.ok(csv.startsWith('q,a,source\n'))
  assert.ok(csv.includes('"Cell division, ""part 1"""'))
})

test('Tasks: detectCompareSubjects recognizes compare, difference between, and vs', () => {
  assert.deepEqual(detectCompareSubjects('Compare Darcy and Wickham?'), [
    'Darcy',
    'Wickham',
  ])
  assert.deepEqual(detectCompareSubjects('What is the difference between A and B'), [
    'A',
    'B',
  ])
  assert.deepEqual(detectCompareSubjects('Elizabeth vs Jane'), ['Elizabeth', 'Jane'])
  assert.equal(detectCompareSubjects('Who is Elizabeth Bennet?'), null)
})
