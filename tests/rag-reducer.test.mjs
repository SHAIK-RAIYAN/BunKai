import test from 'node:test'
import assert from 'node:assert/strict'
import { askReducer, createInitialAskState } from '../src/rag/state/askReducer.ts'

test('AskReducer: full lifecycle from ASK_START -> STREAM_DELTA -> STREAM_DONE', () => {
  let state = createInitialAskState({ kind: 'book', documentId: 'doc-1' }, 'concise')
  const thread = {
    id: 't1',
    documentKey: 'doc-1',
    title: 'Who is Darcy?',
    createdAt: 1000,
    updatedAt: 1000,
    messageCount: 0,
  }
  const userMsg = {
    id: 'm1',
    threadId: 't1',
    role: 'user',
    content: 'Who is Darcy?',
    createdAt: 1000,
  }

  state = askReducer(state, {
    type: 'ASK_START',
    thread,
    userMessage: userMsg,
    assistantMessageId: 'm2',
  })
  assert.equal(state.activeThreadId, 't1')
  assert.equal(state.messages.length, 1)
  assert.equal(state.streaming?.phase, 'searching')

  state = askReducer(state, { type: 'ASK_PHASE', phase: 'generating' })
  state = askReducer(state, { type: 'STREAM_DELTA', text: 'Mr. Darcy ' })
  state = askReducer(state, { type: 'STREAM_DELTA', text: 'is wealthy [1].' })
  assert.equal(state.streaming?.rawText, 'Mr. Darcy is wealthy [1].')

  state = askReducer(state, {
    type: 'STREAM_DONE',
    message: {
      id: 'm2',
      threadId: 't1',
      role: 'assistant',
      content: 'Mr. Darcy is wealthy [1].',
      createdAt: 2000,
      status: 'complete',
    },
  })
  assert.equal(state.streaming, null)
  assert.equal(state.messages.length, 2)
  assert.equal(state.messages[1].status, 'complete')
})

test('AskReducer: STREAM_ERROR clears streaming and records error', () => {
  let state = createInitialAskState()
  state = askReducer(state, {
    type: 'ASK_START',
    thread: {
      id: 't1',
      documentKey: 'doc-1',
      title: 'Test',
      createdAt: 1,
      updatedAt: 1,
      messageCount: 0,
    },
    userMessage: {
      id: 'u1',
      threadId: 't1',
      role: 'user',
      content: 'Test',
      createdAt: 1,
    },
    assistantMessageId: 'a1',
  })
  state = askReducer(state, {
    type: 'STREAM_ERROR',
    error: { code: 'AUTH', message: 'Invalid API key' },
  })
  assert.equal(state.streaming, null)
  assert.equal(state.error?.code, 'AUTH')
})
