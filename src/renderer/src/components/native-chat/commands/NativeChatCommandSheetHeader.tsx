import { SquareTerminal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  AgentSessionBackgroundTask,
  AgentSessionBackgroundTaskRunState
} from '../../../../../shared/agent-session/background-tasks/agent-session-background-task-wire'
import type { NativeChatSubagentState } from '../../../../../shared/native-chat/native-chat-types'
import type { StructuredSessionTaskStop } from '../tools/tasks/use-structured-session-task-stop'
import { sayBackgroundTaskTranslated as sayTask } from '../tools/tasks/background-task-words-text'
import { SubagentElapsed } from '../subagents/NativeChatSubagentRun'
import { NativeChatSubagentStatusIcon } from '../subagents/NativeChatSubagentStatusIcon'
import { sayNativeChatSubagentStateHeading } from '../subagents/native-chat-subagent-group-words-text'

/** Roster vocabulary to the subagent sheet's, so both sheets say state the same way. */
const SHEET_STATE: Record<AgentSessionBackgroundTaskRunState, NativeChatSubagentState> = {
  working: 'working',
  monitoring: 'working',
  waiting: 'working',
  blocked: 'failed',
  done: 'completed',
  idle: 'stopped',
  unverifiable: 'unverifiable'
}

/** Tops a command's sheet: its name, state and elapsed time, Stop while it runs, and Close. */
export function NativeChatCommandSheetHeader({
  titleId,
  label,
  task,
  live,
  supportsStop,
  stop,
  onClose
}: {
  titleId: string
  label: string
  /** The roster's entry for the command; absent for a foreground call or once the roster drops it. */
  task: AgentSessionBackgroundTask | undefined
  /** The roster lists it among running work. */
  live: boolean
  supportsStop: boolean
  stop: StructuredSessionTaskStop
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const state = task ? (SHEET_STATE[task.state ?? 'working'] ?? 'unverifiable') : null
  const counting = state === 'working'
  const canStop = task !== undefined && live && supportsStop && task.stoppable !== false
  const stopping = canStop && stop.stoppingTaskIds.has(task.id)
  return (
    <div className="flex shrink-0 items-start gap-2 border-b border-border/60 py-2 pr-2 pl-4">
      <div className="min-w-0 flex-1">
        <div className="flex h-6 min-w-0 items-center gap-1.5 text-chat-foreground-strong">
          {state ? (
            <NativeChatSubagentStatusIcon state={state} />
          ) : (
            <SquareTerminal aria-hidden className="size-3.5 shrink-0 text-chat-foreground-faint" />
          )}
          <h2 id={titleId} className="min-w-0 truncate text-sm font-semibold" title={label}>
            {label}
          </h2>
          <span className="shrink-0 rounded-full border border-border px-1.5 font-sans text-3xs text-chat-foreground-faint">
            {t('components.native-chat.commandOutput.readOnly', 'Read-only')}
          </span>
        </div>
        {/* Keeps its height without a known state, so the header never shrinks as the roster changes. */}
        <div
          aria-live="polite"
          className="h-4 min-w-0 truncate pl-[18px] text-xs text-chat-foreground-faint tabular-nums"
        >
          {state ? sayNativeChatSubagentStateHeading(state) : null}
          {state && task?.startedAt !== undefined ? (
            // Ticking digits stay out of live announcements.
            <span aria-hidden={counting || undefined}>
              {' · '}
              <SubagentElapsed startedAt={task.startedAt} settledAt={null} counting={counting} />
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex h-6 shrink-0 items-center gap-1">
        {canStop ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={stopping}
            onClick={() => stop.onStop(task.id)}
          >
            {stopping ? t('components.native-chat.status.stopping', 'Stopping…') : sayTask('stop')}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t('components.native-chat.subagents.close', 'Close')}
          onClick={onClose}
        >
          <X aria-hidden className="size-4" />
        </Button>
      </div>
    </div>
  )
}
