import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSseStream } from '../src/rag/providers/sse.ts'

function streamFromChunks(chunks) {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c))
      controller.close()
    },
  })
}

test('SSE Parser: handles CRLF, split chunks, comment lines, multiple events, and [DONE]', async () => {
  const stream = streamFromChunks([
    ': openrouter keep-alive\r\n\r\n',
    'data: {"choices":[{"delta":{"con',
    'tent":"Hello"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":" world"}}]}\n\n',
    'event: content_block_delta\ndata: {"type":"text"}\n\n',
    'data: [DONE]\n\n',
    'data: {"ignored":"after done"}\n\n',
  ])

  const events = []
  for await (const evt of parseSseStream(stream)) {
    events.push(evt)
  }

  assert.strictEqual(events.length, 3)
  assert.strictEqual(JSON.parse(events[0].data).choices[0].delta.content, 'Hello')
  assert.strictEqual(JSON.parse(events[1].data).choices[0].delta.content, ' world')
  assert.strictEqual(events[2].event, 'content_block_delta')
  assert.strictEqual(events[2].data, '{"type":"text"}')
})
