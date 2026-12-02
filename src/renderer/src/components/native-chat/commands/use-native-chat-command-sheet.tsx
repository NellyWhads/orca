import { useEffect, useId, useRef } from 'react'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import type { StructuredSessionBackgroundTasksView } from '../../../../../shared/agent-session/view/structured-session-background-tasks-view'
import type { StructuredSessionTaskStop } from '../tools/tasks/use-structured-session-task-stop'
import { useHostStructuredAgent } from '@/runtime/native-chat/agent-catalogs/use-host-structured-agent'
import { closeNativeChatCommand, useNativeChatOpenCommand } from './native-chat-open-command'
import { journaledCommandTask } from './native-chat-command-journal-task'
import { NativeChatCommandOutputProvider } from './native-chat-command-output-context'
import { NativeChatCommandSheetHeaderContext } from './NativeChatCommandSheet'
import { NativeChatCommandSheetHeader } from './NativeChatCommandSheetHeader'

/** A structured chat's command output scope and its open command sheet's header, which shares the dock's Stop. */
export function useNativeChatCommandSheet({
  agent,
  target,
  sessionId,
  paneKey,
  sessionKey,
  background,
  journalItems,
  stop
}: {
  agent: string
  target: RuntimeClientTarget
  sessionId: string
  paneKey: string
  /** Changes when the pane's conversation is replaced, which closes the sheet; null while not yet known. */
  sessionKey: string | null
  background: StructuredSessionBackgroundTasksView
  journalItems: readonly AgentJournalRenderItem[] | undefined
  stop: StructuredSessionTaskStop
}): (pane: React.ReactNode) => React.ReactNode {
  const command = useNativeChatOpenCommand(paneKey)
  const liveOutput = useHostStructuredAgent(target, agent)?.capabilities.liveCommandOutput
  const titleId = useId()
  const sessionRef = useRef({ paneKey, sessionKey })
  useEffect(() => {
    const previous = sessionRef.current
    if (sessionKey === null && previous.paneKey === paneKey) {
      return
    }
    sessionRef.current = { paneKey, sessionKey }
    if (
      previous.paneKey === paneKey &&
      previous.sessionKey !== null &&
      previous.sessionKey !== sessionKey
    ) {
      closeNativeChatCommand(paneKey)
    }
  }, [paneKey, sessionKey])
  const { tasks, settledTasks, supportsStop } = background
  const taskId = command && 'taskId' in command.subject ? command.subject.taskId : null
  // A foreground command opened by its call has no roster entry; its header offers only Close.
  const task =
    taskId === null
      ? undefined
      : (tasks.find((entry) => entry.id === taskId) ??
        settledTasks.find((entry) => entry.id === taskId) ??
        // The roster drops a finished task; its transcript row still says how it ended.
        journaledCommandTask(journalItems, taskId))
  const header = command ? (
    <NativeChatCommandSheetHeader
      titleId={titleId}
      // The roster may drop a finished command while its sheet is open; the row's words stay its title.
      label={task?.description ?? task?.name ?? command.label}
      task={task}
      live={tasks.some((entry) => entry.id === taskId)}
      supportsStop={supportsStop}
      stop={stop}
      onClose={() => closeNativeChatCommand(paneKey)}
    />
  ) : null
  const chrome = { titleId, header }
  return (pane) => (
    <NativeChatCommandOutputProvider
      target={target}
      sessionId={sessionId}
      paneKey={paneKey}
      tasks={tasks}
      settledTasks={settledTasks}
      liveOutput={liveOutput}
    >
      <NativeChatCommandSheetHeaderContext value={chrome}>
        {pane}
      </NativeChatCommandSheetHeaderContext>
    </NativeChatCommandOutputProvider>
  )
}
