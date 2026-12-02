// Byte windows over a command's output, shared by the file reader and the in-memory buffer.

/** One read's ceiling, so a fast writer cannot make a single reply large. */
export const COMMAND_OUTPUT_CHUNK_BYTES = 64 * 1024
/** A first read of a long file starts this far from its end; older output stays on disk. */
export const COMMAND_OUTPUT_FIRST_READ_TAIL_BYTES = 1024 * 1024
/** A reader this far behind a fast writer jumps to its last chunk instead of replaying the backlog. */
export const COMMAND_OUTPUT_LAG_SKIP_BYTES = 2 * 1024 * 1024

export type CommandOutputChunk = {
  text: string
  offset: number
  more: boolean
  skippedBytes?: number
  reset?: true
}

/** Bytes of an incomplete UTF-8 sequence at the end, held back until the rest arrives. */
export function incompleteUtf8Tail(bytes: Uint8Array): number {
  // A sequence is at most 4 bytes; look back over at most 3 continuation bytes to its lead.
  for (let back = 1; back <= Math.min(4, bytes.length); back++) {
    const byte = bytes[bytes.length - back]
    if ((byte & 0xc0) === 0x80) {
      continue
    }
    const length = byte >= 0xf0 ? 4 : byte >= 0xe0 ? 3 : byte >= 0xc0 ? 2 : 1
    return length > back ? back : 0
  }
  return 0
}

/** Continuation bytes at the start, left behind when a read starts mid-character. */
export function leadingContinuationBytes(bytes: Uint8Array): number {
  let count = 0
  while (count < bytes.length && count < 3 && (bytes[count] & 0xc0) === 0x80) {
    count++
  }
  return count
}

export type CommandOutputReadWindow = {
  start: number
  length: number
  skippedBytes: number
  reset: boolean
}

/** Where a read from `offset` starts in a file of `size` bytes, and what it leaves out. */
export function commandOutputReadWindow(size: number, offset: number): CommandOutputReadWindow {
  const reset = offset > size
  let start = reset ? 0 : offset
  let skippedBytes = 0
  const backlog = size - start
  if (start === 0 && backlog > COMMAND_OUTPUT_FIRST_READ_TAIL_BYTES) {
    // A first read of a long file shows its recent history, not its beginning.
    skippedBytes = backlog - COMMAND_OUTPUT_FIRST_READ_TAIL_BYTES
  } else if (backlog > COMMAND_OUTPUT_LAG_SKIP_BYTES) {
    // Landing one chunk from the end lets the next read catch the writer instead of trailing it.
    skippedBytes = backlog - COMMAND_OUTPUT_CHUNK_BYTES
  }
  start += skippedBytes
  return { start, length: Math.min(COMMAND_OUTPUT_CHUNK_BYTES, size - start), skippedBytes, reset }
}

/** The chunk a read of `bytes` at `window` yields: whole characters only, the rest held for the next read. */
export function decodeCommandOutputBytes(
  bytes: Uint8Array,
  window: CommandOutputReadWindow,
  size: number
): CommandOutputChunk {
  let start = window.start
  let skippedBytes = window.skippedBytes
  let view = bytes
  if (skippedBytes > 0) {
    const lead = leadingContinuationBytes(view)
    view = view.subarray(lead)
    skippedBytes += lead
    start += lead
  }
  const complete = view.subarray(0, view.length - incompleteUtf8Tail(view))
  return {
    text: Buffer.from(complete.buffer, complete.byteOffset, complete.byteLength).toString('utf8'),
    offset: start + complete.length,
    // Held-back bytes at the end of the file wait for their writer, not for another read.
    more: start + view.length < size,
    ...(skippedBytes > 0 ? { skippedBytes } : {}),
    ...(window.reset ? { reset: true as const } : {})
  }
}
