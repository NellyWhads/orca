import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { ClaudePaneAccountPins } from './claude-pane-account-pins'

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

function pinsRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'orca-pane-pins-'))
  roots.push(root)
  return root
}

it("keeps a plain shell's pin across an app restart, and drops it when the pane exits", async () => {
  const root = pinsRoot()
  const choice = { accountId: 'personal', source: 'explicit' } as const
  // A PTY id holds its worktree's path, which a file name could not.
  const ptyId = `repo::/${'deep/'.repeat(80)}@@pty1`
  await new ClaudePaneAccountPins(root).note(ptyId, choice)
  // The daemon kept the pane running while the app restarted; nothing else remembers its pin.
  const restarted = new ClaudePaneAccountPins(root)
  await restarted.loaded
  expect(restarted.pin(ptyId)).toEqual(choice)
  expect(restarted.pinnedPtyIds()).toEqual([ptyId])
  await restarted.forget(ptyId)
  const after = new ClaudePaneAccountPins(root)
  await after.loaded
  expect(after.pin(ptyId)).toBeUndefined()
})

it('still counts a pane pinned when its saved pin is unreadable', async () => {
  const root = pinsRoot()
  mkdirSync(join(root, 'panes'), { recursive: true })
  writeFileSync(join(root, 'panes', 'pty-2'), 'not a request/\npty-2')
  const pins = new ClaudePaneAccountPins(root)
  await pins.loaded
  expect(pins.pin('pty-2')).toBeDefined()
})
