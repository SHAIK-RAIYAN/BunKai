const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

/** Pure TypeScript SHA-256 fallback for insecure HTTP/webview contexts without crypto.subtle. */
function sha256HexFallback(bytes: Uint8Array): string {
  const bitLen = BigInt(bytes.length) * 8n
  const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64
  const padded = new Uint8Array(bytes.length + 1 + padLen + 8)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  new DataView(padded.buffer).setBigUint64(padded.length - 8, bitLen, false)

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ])
  const w = new Uint32Array(64)
  const view = new DataView(padded.buffer)

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false)
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3)
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))
      const ch = (e & f) ^ (~e & g)
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0
      hh = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }
    h[0] = (h[0] + a) >>> 0
    h[1] = (h[1] + b) >>> 0
    h[2] = (h[2] + c) >>> 0
    h[3] = (h[3] + d) >>> 0
    h[4] = (h[4] + e) >>> 0
    h[5] = (h[5] + f) >>> 0
    h[6] = (h[6] + g) >>> 0
    h[7] = (h[7] + hh) >>> 0
  }

  return Array.from(h, (v) => v.toString(16).padStart(8, '0')).join('')
}

/**
 * Computes a fast, non-blocking SHA-256 content fingerprint for any document File/Blob.
 * For large files (>4MB), samples the head, middle, and tail with byte size to guarantee
 * instant O(1) performance (<10ms) without allocating multi-hundred megabyte buffers.
 */
export async function computeDocumentFingerprint(file: Blob): Promise<string> {
  const size = file.size
  const SAMPLE_SIZE = 64 * 1024 // 64KB per chunk

  let bufferToHash: ArrayBuffer

  if (size <= SAMPLE_SIZE * 3) {
    // Small file: hash the whole buffer directly
    bufferToHash = await file.arrayBuffer()
  } else {
    // Large file: sample head, middle, tail + file size
    const head = file.slice(0, SAMPLE_SIZE)
    const midStart = Math.floor(size / 2) - Math.floor(SAMPLE_SIZE / 2)
    const mid = file.slice(midStart, midStart + SAMPLE_SIZE)
    const tail = file.slice(size - SAMPLE_SIZE, size)

    const [headBuf, midBuf, tailBuf] = await Promise.all([
      head.arrayBuffer(),
      mid.arrayBuffer(),
      tail.arrayBuffer(),
    ])

    // Allocate combined buffer: head + mid + tail + 8 bytes for file size
    const combined = new Uint8Array(headBuf.byteLength + midBuf.byteLength + tailBuf.byteLength + 8)
    let offset = 0

    combined.set(new Uint8Array(headBuf), offset)
    offset += headBuf.byteLength

    combined.set(new Uint8Array(midBuf), offset)
    offset += midBuf.byteLength

    combined.set(new Uint8Array(tailBuf), offset)
    offset += tailBuf.byteLength

    // Append 64-bit integer for exact byte length
    const view = new DataView(combined.buffer, offset, 8)
    view.setBigUint64(0, BigInt(size), true)

    bufferToHash = combined.buffer
  }

  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', bufferToHash)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
  }

  return sha256HexFallback(new Uint8Array(bufferToHash))
}

/**
 * Checks if the leading bytes of a file look like an HTML page (e.g. broken download redirect).
 */
export async function looksLikeHtmlFile(file: Blob): Promise<boolean> {
  try {
    const headSlice = file.slice(0, Math.min(256, file.size))
    const text = new TextDecoder().decode(await headSlice.arrayBuffer()).trimStart().toLowerCase()
    return text.startsWith('<!doctype html') || text.startsWith('<html')
  } catch {
    return false
  }
}

/**
 * Detects whether a file is an EPUB, PDF, or unsupported format based on
 * MIME type, file extension, and initial magic bytes.
 */
export async function detectDocumentFormat(file: File | Blob, filename: string): Promise<'epub' | 'pdf' | null> {
  const lowerName = filename.toLowerCase()

  // 1. Extension check
  if (lowerName.endsWith('.pdf')) return 'pdf'
  if (lowerName.endsWith('.epub')) return 'epub'

  // 2. MIME type check
  if (file.type === 'application/pdf') return 'pdf'
  if (file.type === 'application/epub+zip') return 'epub'

  // 3. Magic bytes inspection
  try {
    const headSlice = file.slice(0, Math.min(1024, file.size))
    const headBuf = await headSlice.arrayBuffer()
    const bytes = new Uint8Array(headBuf)

    // PDF magic bytes: '%PDF-' within first 1024 bytes
    for (let i = 0; i <= bytes.length - 4; i++) {
      if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46) {
        return 'pdf'
      }
    }

    // EPUB is a ZIP archive: 'PK\x03\x04'
    if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
      return 'epub'
    }
  } catch (err) {
    console.warn('Magic byte inspection failed:', err)
  }

  return null
}
