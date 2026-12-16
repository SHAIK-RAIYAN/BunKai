import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  appendMessage,
  countChats,
  createThread,
  deleteAllChats,
  deleteThread,
  exportThreadMarkdown,
  listMessages,
  listThreads,
  renameThread,
} from '../src/rag/chat/chatStore.ts'

test('ChatStore: thread & message CRUD, ordering, rename, delete, and Markdown export', async () => {
  await deleteAllChats()

  const t1 = await createThread('doc-1', 'What happens in chapter 1?')
  const t2 = await createThread('doc-1', 'Who is Mr. Darcy?')
  await renameThread(t2.id, 'Mr. Darcy background')

  const threads = await listThreads('doc-1')
  assert.equal(threads.length, 2)
  assert.equal(threads[0].id, t2.id)
  assert.equal(threads[0].title, 'Mr. Darcy background')

  await appendMessage({
    id: 'm1',
    threadId: t1.id,
    role: 'user',
    content: 'What happens in chapter 1?',
    createdAt: 1000,
  })
  await appendMessage({
    id: 'm2',
    threadId: t1.id,
    role: 'assistant',
    content: 'Mrs. Bennet urges Mr. Bennet to visit Mr. Bingley [1].',
    createdAt: 2000,
    status: 'complete',
    citations: [
      {
        n: 1,
        documentId: 'doc-1',
        bookTitle: 'Pride and Prejudice',
        label: 'Chapter 1 · 1%',
        href: 'epubcfi(/6/2!/4/2:0)',
        snippet: 'Mr. Bennet was among the earliest...',
        chunkOrdinal: 0,
        source: 'text',
        support: 'strong',
      },
    ],
  })

  const msgs = await listMessages(t1.id)
  assert.equal(msgs.length, 2)
  assert.equal(msgs[0].role, 'user')
  assert.equal(msgs[1].role, 'assistant')

  const counts = await countChats()
  assert.equal(counts.threads, 2)
  assert.equal(counts.messages, 2)

  const md = exportThreadMarkdown(t1, msgs)
  assert.ok(md.includes('# What happens in chapter 1?'))
  assert.ok(md.includes('- [1] Pride and Prejudice — Chapter 1 · 1%'))
  assert.ok(!md.includes('epubcfi('))

  await deleteThread(t1.id)
  const afterDelete = await countChats()
  assert.equal(afterDelete.threads, 1)
  assert.equal(afterDelete.messages, 0)

  await deleteAllChats()
})
