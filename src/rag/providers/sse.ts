/**
 * Pure SSE (Server-Sent Events) line & event parser.
 * Handles \r\n, chunk boundaries mid-line/mid-JSON, comment lines (:),
 * event names, and [DONE] termination.
 */

export interface SseEvent {
  event?: string
  data: string
}

export async function* parseSseStream(
  body: ReadableStream<Uint8Array>,
): AsyncIterable<SseEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let currentEvent: string | undefined
  let dataLines: string[] = []

  const flushEvent = (): SseEvent | null => {
    if (dataLines.length === 0) {
      currentEvent = undefined
      return null
    }
    const data = dataLines.join('\n')
    const evt: SseEvent = currentEvent ? { event: currentEvent, data } : { data }
    currentEvent = undefined
    dataLines = []
    return evt
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      let newlineIdx: number
      while ((newlineIdx = buffer.indexOf('\n')) !== -1) {
        let line = buffer.slice(0, newlineIdx)
        buffer = buffer.slice(newlineIdx + 1)
        if (line.endsWith('\r')) {
          line = line.slice(0, -1)
        }

        if (line === '') {
          const evt = flushEvent()
          if (evt) {
            if (evt.data === '[DONE]') return
            yield evt
          }
          continue
        }

        if (line.startsWith(':')) {
          continue
        }

        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim()
          continue
        }

        if (line.startsWith('data:')) {
          const rawData = line.slice(5)
          const trimmed = rawData.startsWith(' ') ? rawData.slice(1) : rawData
          if (trimmed === '[DONE]') {
            return
          }
          dataLines.push(trimmed)
        }
      }
    }

    buffer += decoder.decode()
    if (buffer.length > 0) {
      const tail = buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer
      if (tail.startsWith('data:')) {
        const rawData = tail.slice(5)
        const trimmed = rawData.startsWith(' ') ? rawData.slice(1) : rawData
        if (trimmed !== '[DONE]') dataLines.push(trimmed)
      }
    }
    const lastEvt = flushEvent()
    if (lastEvt && lastEvt.data !== '[DONE]') {
      yield lastEvt
    }
  } finally {
    try {
      reader.releaseLock()
    } catch {
      // Ignore
    }
  }
}
