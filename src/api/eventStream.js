/** Read UTF-8 SSE frames without losing separators or characters at chunk boundaries. */
export async function readEventStream(body, signal, onFrame) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let lines = []

  function accept(text, atEnd = false) {
    buffer += text
    let separator
    while ((separator = /[\r\n]/.exec(buffer))) {
      const index = separator.index
      const carriageReturn = separator[0] === '\r'
      if (carriageReturn && index === buffer.length - 1 && !atEnd) break

      const line = buffer.slice(0, index)
      const width = carriageReturn && buffer[index + 1] === '\n' ? 2 : 1
      buffer = buffer.slice(index + width)
      if (line) {
        lines.push(line)
      } else if (lines.length) {
        const terminal = onFrame(lines.join('\n'))
        lines = []
        if (terminal) return true
      }
    }
    return false
  }

  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read()
      if (signal.aborted) return false
      if (done) {
        if (accept(decoder.decode(), true)) return true
        // Some servers close immediately after the final data line.
        if (buffer) lines.push(buffer)
        return lines.length > 0 && onFrame(lines.join('\n'))
      }
      if (accept(decoder.decode(value, { stream: true }))) {
        void reader.cancel().catch(() => {})
        return true
      }
    }
    return false
  } finally {
    reader.releaseLock()
  }
}
