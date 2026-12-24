import { describe, expect, it } from 'vitest'
import { observePiCommandOutput, piCommandOutput } from './rpc-command-output-feed'
import type { PiRpcToolEvent } from './rpc-protocol'

const update = (toolName: string, text: string): PiRpcToolEvent => ({
  type: 'tool_execution_update',
  toolCallId: 'call_1|fc_1',
  toolName,
  partialResult: { content: [{ type: 'text', text }] }
})

describe('observePiCommandOutput', () => {
  it('turns a shell call’s rolling snapshots into one growing output', () => {
    const turns = {}
    const buffer = piCommandOutput(turns)
    observePiCommandOutput(turns, {
      type: 'tool_execution_start',
      toolCallId: 'call_1|fc_1',
      toolName: 'bash'
    })
    observePiCommandOutput(turns, update('bash', 'one\ntwo\n'))
    observePiCommandOutput(turns, update('bash', 'two\nthree\n'))
    observePiCommandOutput(turns, {
      type: 'tool_execution_end',
      toolCallId: 'call_1|fc_1',
      toolName: 'bash',
      result: { content: [{ type: 'text', text: 'two\nthree\n\n[Showing lines 2-3 of 3]' }] }
    })
    expect(buffer.read({ toolUseId: 'call_1|fc_1' }, 0)).toMatchObject({
      status: 'output',
      text: 'one\ntwo\nthree\n',
      ended: true
    })
  })

  it('ignores tools that are not shells', () => {
    const turns = {}
    const buffer = piCommandOutput(turns)
    observePiCommandOutput(turns, update('read', 'file text'))
    expect(buffer.read({ toolUseId: 'call_1|fc_1' }, 0)).toEqual({ status: 'pending' })
  })
})
