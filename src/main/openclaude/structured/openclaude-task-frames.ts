// OpenClaude's task_started frames omit is_backgrounded, which Claude Code sends and Orca's background
// task tracker and child-work rows read. The tool call that started the task says whether it was
// sent to the background, so carry that flag onto its task frame.

type Frame = Record<string, unknown>

function isRecord(value: unknown): value is Frame {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toolUseBlocks(frame: Frame): Frame[] {
  const message = frame.message
  const content = isRecord(message) ? message.content : undefined
  return Array.isArray(content)
    ? content.filter((block): block is Frame => isRecord(block) && block.type === 'tool_use')
    : []
}

// On --resume OpenClaude runs its SessionStart:resume hooks under a fresh session id before it
// switches to the resumed one. Orca reads SessionStart hook frames as Claude's init proof, so that id
// would refuse the resume; the init frame that follows names the real session.
function withoutResumeHookSessionId(frame: Frame): Frame {
  if (
    frame.type !== 'system' ||
    (frame.subtype !== 'hook_started' && frame.subtype !== 'hook_response') ||
    frame.hook_name !== 'SessionStart:resume' ||
    !('session_id' in frame)
  ) {
    return frame
  }
  const { session_id: _untrusted, ...rest } = frame
  return rest
}

/** One connection's normalizer: it remembers that connection's background tool calls. */
export function createOpenClaudeTaskFrameNormalizer(): (frame: Frame) => Frame {
  const backgrounded = new Set<string>()
  return (input) => {
    const frame = withoutResumeHookSessionId(input)
    if (frame.type === 'assistant') {
      for (const block of toolUseBlocks(frame)) {
        const input = block.input
        if (typeof block.id === 'string' && isRecord(input) && input.run_in_background === true) {
          backgrounded.add(block.id)
        }
      }
      return frame
    }
    if (
      frame.type !== 'system' ||
      frame.subtype !== 'task_started' ||
      'is_backgrounded' in frame ||
      typeof frame.tool_use_id !== 'string'
    ) {
      return frame
    }
    return { ...frame, is_backgrounded: backgrounded.has(frame.tool_use_id) }
  }
}
