import { claudePtyAccountPin } from '../../../../shared/agent-accounts/claude/claude-launch-config-account'
import { getClaudePaneAccountPins } from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import type { RuntimePtyWorktreeRecord } from '../../terminal/records/runtime-terminal-state-records'

/** A pane a global switch leaves alone: its recipe names its account, or, for a plain shell, the
 *  host's pane pin registry does. */
export function isClaudePtyPinned(
  pty: Pick<RuntimePtyWorktreeRecord, 'ptyId' | 'launchConfig' | 'savedTerminalLaunchResult'>
): boolean {
  return Boolean(claudePtyAccountPin(pty) ?? getClaudePaneAccountPins()?.pin(pty.ptyId))
}

/** Pins saved before an app restart, read before a pinned pane can be counted to move. */
export async function claudePanePinsLoaded(): Promise<void> {
  await getClaudePaneAccountPins()?.loaded
}

/** The panes an automatic switch may move or start from, once pins saved before a restart are read. */
export async function unpinnedClaudePanes<
  T extends { pty: Parameters<typeof isClaudePtyPinned>[0] }
>(panes: readonly T[]): Promise<T[]> {
  await claudePanePinsLoaded()
  return panes.filter((pane) => !isClaudePtyPinned(pane.pty))
}
