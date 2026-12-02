import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { NativeChatBackgroundTaskBlock } from '../../../../../../shared/native-chat/native-chat-types'
import type { AgentSessionBackgroundTask } from '../../../../../../shared/agent-session/background-tasks/agent-session-background-task-wire'
import { nativeChatAppearanceStyle } from '../../appearance/native-chat-appearance-style'
import { NativeChatCommandOutputProvider } from '../../commands/native-chat-command-output-context'
import { NativeChatBackgroundTaskRun } from './NativeChatBackgroundTaskRun'

const STDOUT = `{ "id": "item-001", "status": "ok", "owner": { "name": "example-user" },
  "note": "synthetic fixture output for layout only" },
{ "id": "item-002", "status": "ok", "owner": { "name": "example-user" } }
]`

// ACP handoff tasks are keyed by their call id; that is what marks the report as stdout.
const handoff = (
  id: string,
  label: string,
  fields: Partial<NativeChatBackgroundTaskBlock> = {}
): NativeChatBackgroundTaskBlock => ({
  type: 'background-task',
  taskId: id,
  parentToolUseId: id,
  kind: 'command',
  label,
  state: 'done',
  startedAt: 0,
  settledAt: 34_000,
  summary: STDOUT,
  ...fields
})

/** agy command rows: done and collapsed, failed with its last line, and a provider sentence kept inline. */
export const agyCommandRows = defineFixture({
  width: 640,
  render: () => (
    <div className="bg-background p-4">
      <NativeChatBackgroundTaskRun
        block={handoff('call-1', 'example-cli items list --owner example-user --limit 20 --json', {
          settledAt: 45_000
        })}
      />
      <NativeChatBackgroundTaskRun
        block={handoff('call-2', 'example-cli users show example-user', {
          state: 'blocked',
          summary: undefined,
          error: 'Fetching user…\nerror: user_not_found (example-user)'
        })}
      />
      <NativeChatBackgroundTaskRun
        block={{
          type: 'background-task',
          taskId: 'bg-7',
          parentToolUseId: 'toolu_7',
          kind: 'command',
          label: 'Run the unit tests',
          state: 'done',
          summary: 'Background command "Run the unit tests" completed (exit code 0)'
        }}
      />
    </div>
  )
})

/** The same done row opened on its output. */
export const agyCommandExpanded = defineFixture({
  width: 640,
  render: () => (
    <div className="bg-background p-4">
      <NativeChatBackgroundTaskRun
        block={handoff('call-3', 'example-cli items list --limit 30 | grep -i status')}
      />
    </div>
  ),
  interact: async (frame) => {
    const toggle = frame.querySelector('button[aria-expanded]')
    if (toggle instanceof HTMLButtonElement) {
      toggle.click()
    }
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
})
const CLAUDE_LIVE_OUTPUT = { tools: ['Bash'] }

const now = Date.now()
const build: NativeChatBackgroundTaskBlock = {
  type: 'background-task',
  taskId: 'bgb0wl2zf',
  kind: 'command',
  label: 'Watch the web build',
  state: 'working',
  startedAt: now - 95_000
}
const server: NativeChatBackgroundTaskBlock = {
  ...build,
  taskId: 'b6mx8rx10',
  label: 'Run the dev server',
  startedAt: now - 30_000
}
const readable: AgentSessionBackgroundTask[] = [
  { id: build.taskId, kind: 'command', description: build.label, outputReadable: true }
]

/** The build's host streams its output, so its row carries the open icon; the server's row stays text. */
export const readableAndPlainRows = defineFixture({
  width: 560,
  render: () => (
    <div
      className="native-chat-appearance bg-chat-canvas p-3"
      style={nativeChatAppearanceStyle({})}
    >
      <NativeChatCommandOutputProvider
        target={{ kind: 'local' }}
        sessionId="fixture-session"
        paneKey="fixture:pane"
        tasks={readable}
        settledTasks={[]}
        liveOutput={CLAUDE_LIVE_OUTPUT}
      >
        <NativeChatBackgroundTaskRun block={build} />
        <NativeChatBackgroundTaskRun block={server} />
      </NativeChatCommandOutputProvider>
    </div>
  )
})
