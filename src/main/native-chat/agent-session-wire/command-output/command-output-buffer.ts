// Live shell output for agents that push it over their protocol, held in memory and read like Claude's task files.

import type { AgentSessionReadCommandOutputResult } from '../../../../shared/rpc-contract/native-chat/agent-session-command-output-params'
import type { StructuredAgentSessionCommandOutputs } from '../providers/structured-agent-session-adapter-stop'
import {
  COMMAND_OUTPUT_CHUNK_BYTES,
  COMMAND_OUTPUT_FIRST_READ_TAIL_BYTES,
  commandOutputReadWindow,
  decodeCommandOutputBytes
} from './command-output-window'

const MAX_TRACKED_CALLS = 16
/** Small deltas gather into a string until this many bytes, so a chatty command holds few buffers. */
const PENDING_FLUSH_BYTES = 16 * 1024
/** Rolling-tail overlap candidates tried before a snapshot starts the output over. */
const MAX_OVERLAP_PROBES = 8

type BufferedCall = {
  taskId?: string
  chunks: Buffer[]
  pending: string
  pendingBytes: number
  /** Absolute offset of the first byte still held. */
  base: number
  total: number
  /** A snapshot that could not continue the last one started the output over here. */
  restartAt: number
  ended: boolean
  /** The provider's last whole-output snapshot, which the next one is compared with. */
  snapshot?: string
}

export type CommandOutputTarget = { taskId: string } | { toolUseId: string }

export type CommandOutputBufferLimits = { maxCalls: number; maxBytes: number }

/** One session's running commands, keyed by the tool call that runs each. Offsets are UTF-8 bytes. */
export class CommandOutputBuffer {
  private readonly calls = new Map<string, BufferedCall>()
  private readonly byTask = new Map<string, string>()
  private readonly readable = new Set<string>()

  constructor(
    private readonly limits: CommandOutputBufferLimits = {
      maxCalls: MAX_TRACKED_CALLS,
      maxBytes: COMMAND_OUTPUT_FIRST_READ_TAIL_BYTES
    }
  ) {}

  /** A command began; `taskId` names it on the background roster too. */
  start(callId: string, taskId?: string): void {
    const call = this.track(callId)
    if (taskId !== undefined && call.taskId === undefined) {
      call.taskId = taskId
      this.byTask.set(taskId, callId)
      this.readable.add(taskId)
    }
  }

  /** Output the provider streams as deltas. */
  append(callId: string, text: string): void {
    if (text.length > 0) {
      this.push(this.track(callId), text)
    }
  }

  /** Output the provider resends whole, or as a rolling tail of whole lines, each time it grows. */
  replace(callId: string, snapshot: string): void {
    const call = this.track(callId)
    const added = continuationOf(call.snapshot ?? '', snapshot)
    call.snapshot = snapshot
    if (added === null) {
      call.chunks = []
      call.pending = ''
      call.pendingBytes = 0
      call.base = call.total
      call.restartAt = call.total
      this.push(call, snapshot)
    } else if (added.length > 0) {
      this.push(call, added)
    }
  }

  end(callId: string): void {
    const call = this.calls.get(callId)
    if (call) {
      call.ended = true
    }
  }

  /** Background tasks whose output this buffer holds. */
  readableTaskIds(): ReadonlySet<string> {
    return this.readable
  }

  read(target: CommandOutputTarget, offset: number): AgentSessionReadCommandOutputResult {
    const callId = 'taskId' in target ? this.byTask.get(target.taskId) : target.toolUseId
    const call = callId === undefined ? undefined : this.calls.get(callId)
    if (!call) {
      // A call's first frame may still be on its way; a task the roster never named has none.
      return 'toolUseId' in target ? { status: 'pending' } : { status: 'unavailable' }
    }
    if (call.total === 0 && !call.ended) {
      return { status: 'pending' }
    }
    this.flush(call)
    // A reader at or before a restart holds output the new snapshot repeats; it starts over too.
    const restart = offset > call.total || (call.restartAt > 0 && offset <= call.restartAt)
    let window = commandOutputReadWindow(call.total, restart ? call.restartAt : offset)
    if (window.start < call.base) {
      // Older bytes were dropped; the reader picks up at what is still held.
      window = {
        ...window,
        start: call.base,
        length: Math.min(COMMAND_OUTPUT_CHUNK_BYTES, call.total - call.base),
        skippedBytes: window.skippedBytes + call.base - window.start
      }
    }
    const chunk = decodeCommandOutputBytes(
      heldBytes(call, window.start, window.length),
      window,
      call.total
    )
    return {
      status: 'output',
      ...chunk,
      ...(restart ? { reset: true as const } : {}),
      ended: call.ended
    }
  }

  private track(callId: string): BufferedCall {
    const existing = this.calls.get(callId)
    if (existing) {
      return existing
    }
    const call: BufferedCall = {
      chunks: [],
      pending: '',
      pendingBytes: 0,
      base: 0,
      total: 0,
      restartAt: 0,
      ended: false
    }
    this.calls.set(callId, call)
    while (this.calls.size > this.limits.maxCalls) {
      this.evict(callId)
    }
    return call
  }

  /** The oldest ended call goes first; a running one only when every other is still running. */
  private evict(keep: string): void {
    let victim: string | undefined
    for (const [id, call] of this.calls) {
      if (id !== keep && (call.ended || victim === undefined)) {
        victim = id
        if (call.ended) {
          break
        }
      }
    }
    const call = victim === undefined ? undefined : this.calls.get(victim)
    if (victim === undefined || !call) {
      return
    }
    this.calls.delete(victim)
    if (call.taskId !== undefined) {
      this.byTask.delete(call.taskId)
      this.readable.delete(call.taskId)
    }
  }

  private push(call: BufferedCall, text: string): void {
    const bytes = Buffer.byteLength(text, 'utf8')
    call.pending += text
    call.pendingBytes += bytes
    call.total += bytes
    if (call.pendingBytes >= PENDING_FLUSH_BYTES) {
      this.flush(call)
    }
  }

  private flush(call: BufferedCall): void {
    if (call.pendingBytes > 0) {
      call.chunks.push(Buffer.from(call.pending, 'utf8'))
      call.pending = ''
      call.pendingBytes = 0
    }
    while (call.total - call.base > this.limits.maxBytes) {
      const first = call.chunks[0]!
      const excess = call.total - call.base - this.limits.maxBytes
      if (first.length <= excess) {
        call.chunks.shift()
        call.base += first.length
      } else {
        call.chunks[0] = Buffer.from(first.subarray(excess))
        call.base += excess
      }
    }
  }
}

/** The bytes from absolute `start`, at most `length` of them; the pending string is flushed first. */
function heldBytes(call: BufferedCall, start: number, length: number): Buffer {
  const parts: Buffer[] = []
  let position = call.base
  const end = start + length
  for (const chunk of call.chunks) {
    const chunkEnd = position + chunk.length
    if (chunkEnd > start && position < end) {
      parts.push(
        chunk.subarray(Math.max(0, start - position), Math.min(chunk.length, end - position))
      )
    }
    if (chunkEnd >= end) {
      break
    }
    position = chunkEnd
  }
  return Buffer.concat(parts)
}

/** What `next` adds to `previous`, or null when it does not continue it. A rolling tail drops whole
 *  leading lines, so `next` then starts at some line of `previous` and runs on past its end. */
export function continuationOf(previous: string, next: string): string | null {
  if (next.startsWith(previous)) {
    return next.slice(previous.length)
  }
  const lineEnd = next.indexOf('\n')
  if (lineEnd === -1) {
    return null
  }
  const firstLine = next.slice(0, lineEnd + 1)
  let at = previous.indexOf(firstLine, 1)
  for (let probes = 0; at > 0 && probes < MAX_OVERLAP_PROBES; probes++) {
    // Earliest first: throttled snapshots overlap most of the last one.
    if (previous[at - 1] === '\n' && next.startsWith(previous.slice(at))) {
      return next.slice(previous.length - at)
    }
    at = previous.indexOf(firstLine, at + 1)
  }
  return null
}

/** An adapter's live command output, read from each live session's buffer. */
export function bufferedCommandOutputs(
  bufferOf: (sessionId: string) => CommandOutputBuffer | undefined
): StructuredAgentSessionCommandOutputs {
  return {
    readable: (sessionId) => {
      const readable = bufferOf(sessionId)?.readableTaskIds()
      return readable?.size ? readable : undefined
    },
    read: async ({ sessionId, target, offset }) =>
      bufferOf(sessionId)?.read(target, offset) ?? { status: 'unavailable' }
  }
}
