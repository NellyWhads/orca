import { describe, expect, it } from 'vitest'
import { CommandOutputBuffer, continuationOf } from './command-output-buffer'

/** Read a call from `offset` until the buffer has nothing more, as the client's poll does. */
function drain(
  buffer: CommandOutputBuffer,
  target: { toolUseId: string } | { taskId: string },
  offset = 0
): { text: string; offset: number; reset: boolean; skippedBytes: number; ended: boolean } {
  let text = ''
  let reset = false
  let skippedBytes = 0
  for (;;) {
    const result = buffer.read(target, offset)
    if (result.status !== 'output') {
      return { text, offset, reset, skippedBytes, ended: false }
    }
    if (result.reset) {
      text = ''
      reset = true
    }
    text += result.text
    skippedBytes += result.skippedBytes ?? 0
    offset = result.offset
    if (!result.more) {
      return { text, offset, reset, skippedBytes, ended: result.ended }
    }
  }
}

describe('CommandOutputBuffer', () => {
  it('reads streamed deltas back whole, in order, across reads', () => {
    const buffer = new CommandOutputBuffer()
    const call = { toolUseId: 'call_1' }
    expect(buffer.read(call, 0)).toEqual({ status: 'pending' })
    buffer.start('call_1')
    expect(buffer.read(call, 0)).toEqual({ status: 'pending' })
    buffer.append('call_1', 'build ')
    const first = drain(buffer, call)
    buffer.append('call_1', 'ok ✓\n')
    buffer.end('call_1')
    const rest = drain(buffer, call, first.offset)
    expect(first.text + rest.text).toBe('build ok ✓\n')
    expect(rest.offset).toBe(Buffer.byteLength('build ok ✓\n'))
    expect(rest.ended).toBe(true)
  })

  it('keeps only the newest bytes and says how many a reader missed', () => {
    const buffer = new CommandOutputBuffer({ maxCalls: 4, maxBytes: 10 })
    buffer.append('call_1', 'aaaaa')
    buffer.append('call_1', 'bbbbb')
    buffer.append('call_1', 'ccccc')
    const read = drain(buffer, { toolUseId: 'call_1' })
    expect(read.text).toBe('bbbbbccccc')
    expect(read.skippedBytes).toBe(5)
  })

  it('appends only the new lines of a rolling tail', () => {
    const buffer = new CommandOutputBuffer()
    const call = { toolUseId: 'call_1' }
    buffer.replace('call_1', 'one\ntwo\n')
    const first = drain(buffer, call)
    // The provider's window dropped "one" as "three" and "four" arrived.
    buffer.replace('call_1', 'two\nthree\nfour\n')
    const next = drain(buffer, call, first.offset)
    expect(next.reset).toBe(false)
    expect(first.text + next.text).toBe('one\ntwo\nthree\nfour\n')
  })

  it('starts a reader over when a snapshot does not continue the last', () => {
    const buffer = new CommandOutputBuffer()
    const call = { toolUseId: 'call_1' }
    buffer.replace('call_1', 'progress 10%')
    const first = drain(buffer, call)
    buffer.replace('call_1', 'progress 20%')
    const next = drain(buffer, call, first.offset)
    expect(next).toMatchObject({ text: 'progress 20%', reset: true })
    // Once caught up, the reader reads on without starting over again.
    buffer.replace('call_1', 'progress 20%\ndone\n')
    expect(drain(buffer, call, next.offset)).toMatchObject({ text: '\ndone\n', reset: false })
  })

  it('names a command by its roster task and drops the oldest ended call first', () => {
    const buffer = new CommandOutputBuffer({ maxCalls: 2, maxBytes: 1024 })
    buffer.start('call_1', 'task-1')
    buffer.append('call_1', 'server up\n')
    buffer.start('call_2')
    buffer.end('call_2')
    expect([...buffer.readableTaskIds()]).toEqual(['task-1'])
    expect(drain(buffer, { taskId: 'task-1' }).text).toBe('server up\n')
    buffer.start('call_3')
    // The running background command survives; the ended foreground one made room.
    expect(drain(buffer, { taskId: 'task-1' }).text).toBe('server up\n')
    expect(buffer.read({ toolUseId: 'call_2' }, 0)).toEqual({ status: 'pending' })
    expect(buffer.read({ taskId: 'task-2' }, 0)).toEqual({ status: 'unavailable' })
  })
})

describe('continuationOf', () => {
  it('finds a rolling tail that starts mid-way, but not a line cut part-way', () => {
    expect(continuationOf('a\nb\nc\n', 'b\nc\nd\n')).toBe('d\n')
    expect(continuationOf('a\nxb\n', 'b\nc\n')).toBeNull()
  })
})
