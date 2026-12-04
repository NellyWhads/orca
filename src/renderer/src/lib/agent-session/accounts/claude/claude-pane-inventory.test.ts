import { expect, it } from 'vitest'
import { createTestStore } from '@/store/testing/app-store-test-fixture'
import { makePaneKey } from '../../../../../../shared/workspace-layout/stable-pane-id'
import { localClaudePanes } from './claude-pane-inventory'

const WORKTREE = 'repo::/checkouts/repo'
const TAB = 'tab-1'
const LEAF = '6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f'

it('leaves a live pane the host spawned pinned out of a global switch', () => {
  const store = createTestStore()
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the inventory reads only these tab fields.
  const tab = { id: TAB, worktreeId: WORKTREE, launchAgent: 'claude' } as never
  store.setState({
    tabsByWorktree: { [WORKTREE]: [tab] },
    ptyIdsByTabId: { [TAB]: ['pty-1'] },
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the inventory reads only the leaf map.
    terminalLayoutsByTabId: { [TAB]: { ptyIdsByLeafId: { [LEAF]: 'pty-1' } } } as never,
    paneForegroundAgentByPaneKey: {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the inventory reads only agent and shellForeground.
      [makePaneKey(TAB, LEAF)]: { agent: 'claude' } as never
    }
  })
  const panes = (pinned?: Set<string>) =>
    [...localClaudePanes(store.getState(), { kind: 'local' }, { runtime: 'host' }, pinned)].map(
      (pane) => pane.ptyId
    )
  expect(panes()).toEqual(['pty-1'])
  // A plain shell made with terminal create --account has no recipe; the host's registry names it.
  expect(panes(new Set(['pty-1']))).toEqual([])
})
