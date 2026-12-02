// Gives transcript rows, the agents strip and the command view the session whose command output they read.

import { createContext, use, useMemo } from 'react'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { AgentSessionBackgroundTask } from '../../../../../shared/agent-session/background-tasks/agent-session-background-task-wire'
import type { AgentSessionLiveCommandOutput } from '../../../../../shared/agent-session/capabilities/agent-session-capabilities'
import { openNativeChatCommand } from './native-chat-open-command'

export type NativeChatCommandOutputScope = {
  target: RuntimeClientTarget
  sessionId: string
  paneKey: string
  /** Commands whose host can stream their output, by task id. */
  readable: ReadonlyMap<string, AgentSessionBackgroundTask>
  /** Open a readable command's output in a sheet over the conversation, titled with its row's words. */
  open: (taskId: string, label: string) => void
  /** Open a running foreground command's output by the call that runs it. */
  openToolCall: (toolUseId: string, label: string) => void
}

const NativeChatCommandOutputContext = createContext<NativeChatCommandOutputScope | null>(null)

// Apart from the scope, so the roster changing never re-renders every tool row that asks.
const NativeChatLiveCommandOutputContext = createContext<AgentSessionLiveCommandOutput | undefined>(
  undefined
)

const NO_READABLE: ReadonlyMap<string, AgentSessionBackgroundTask> = new Map()

function readableCommands(
  tasks: readonly AgentSessionBackgroundTask[],
  settledTasks: readonly AgentSessionBackgroundTask[]
): ReadonlyMap<string, AgentSessionBackgroundTask> {
  let readable: Map<string, AgentSessionBackgroundTask> | null = null
  for (const task of [...settledTasks, ...tasks]) {
    if (task.kind === 'command' && task.outputReadable) {
      readable ??= new Map()
      readable.set(task.id, task)
    }
  }
  return readable ?? NO_READABLE
}

export function NativeChatCommandOutputProvider({
  target,
  sessionId,
  paneKey,
  tasks,
  settledTasks,
  liveOutput,
  children
}: {
  target: RuntimeClientTarget
  sessionId: string
  paneKey: string
  tasks: readonly AgentSessionBackgroundTask[]
  settledTasks: readonly AgentSessionBackgroundTask[]
  /** The tools whose running calls this chat's agent streams, as its host declares them. */
  liveOutput: AgentSessionLiveCommandOutput | undefined
  children: React.ReactNode
}): React.JSX.Element {
  const readable = useMemo(() => readableCommands(tasks, settledTasks), [tasks, settledTasks])
  // Keyed by value: a caller that rebuilds the target must not re-render every row that reads this.
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const stableTarget = useMemo<RuntimeClientTarget>(
    () => (environmentId === null ? { kind: 'local' } : { kind: 'environment', environmentId }),
    [environmentId]
  )
  const scope = useMemo<NativeChatCommandOutputScope>(
    () => ({
      target: stableTarget,
      sessionId,
      paneKey,
      readable,
      open: (taskId, label) => openNativeChatCommand(paneKey, { subject: { taskId }, label }),
      openToolCall: (toolUseId, label) =>
        openNativeChatCommand(paneKey, { subject: { toolUseId }, label })
    }),
    [paneKey, readable, sessionId, stableTarget]
  )
  return (
    <NativeChatCommandOutputContext value={scope}>
      <NativeChatLiveCommandOutputContext value={liveOutput}>
        {children}
      </NativeChatLiveCommandOutputContext>
    </NativeChatCommandOutputContext>
  )
}

/** Null outside a structured chat that can read command output. */
export function useNativeChatCommandOutputScope(): NativeChatCommandOutputScope | null {
  return use(NativeChatCommandOutputContext)
}

/** Undefined when the chat's agent streams no command's output, or its host does not say. */
export function useNativeChatLiveCommandOutput(): AgentSessionLiveCommandOutput | undefined {
  return use(NativeChatLiveCommandOutputContext)
}
