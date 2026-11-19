import { describe, expect, it } from 'vitest'
import { createOpenClaudeTaskFrameNormalizer } from './openclaude-task-frames'

// Frame shapes as OpenClaude 0.31.0 writes them through the Agent SDK.
const toolCall = (id: string, name: string, input: Record<string, unknown>) => ({
  type: 'assistant',
  parent_tool_use_id: null,
  message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] }
})
const taskStarted = (toolUseId: string, taskType: string) => ({
  type: 'system',
  subtype: 'task_started',
  task_id: `task-${toolUseId}`,
  tool_use_id: toolUseId,
  task_type: taskType,
  description: 'stub'
})

describe('OpenClaude task frames', () => {
  it('mark a task backgrounded only when its tool call asked for the background', () => {
    const normalize = createOpenClaudeTaskFrameNormalizer()
    normalize(toolCall('bash-bg', 'Bash', { command: 'sleep 9', run_in_background: true }))
    normalize(toolCall('agent-fg', 'Agent', { prompt: 'look around' }))
    normalize(toolCall('agent-bg', 'Agent', { prompt: 'look around', run_in_background: true }))

    expect(normalize(taskStarted('bash-bg', 'local_bash'))).toMatchObject({ is_backgrounded: true })
    expect(normalize(taskStarted('agent-fg', 'local_agent'))).toMatchObject({
      is_backgrounded: false
    })
    expect(normalize(taskStarted('agent-bg', 'local_agent'))).toMatchObject({
      is_backgrounded: true
    })
  })

  it('leave a frame that already says whether it is backgrounded', () => {
    const normalize = createOpenClaudeTaskFrameNormalizer()
    normalize(toolCall('bash-bg', 'Bash', { command: 'sleep 9', run_in_background: true }))
    const reported = { ...taskStarted('bash-bg', 'local_bash'), is_backgrounded: false }
    expect(normalize(reported)).toBe(reported)
  })

  it('drop the fresh session id OpenClaude gives its SessionStart:resume hook frames', () => {
    const normalize = createOpenClaudeTaskFrameNormalizer()
    const hook = {
      type: 'system',
      subtype: 'hook_started',
      hook_name: 'SessionStart:resume',
      hook_event: 'SessionStart',
      session_id: 'fresh-temporary-id'
    }
    expect(normalize(hook)).not.toHaveProperty('session_id')
    const startup = { ...hook, hook_name: 'SessionStart:startup' }
    expect(normalize(startup)).toBe(startup)
  })
})
