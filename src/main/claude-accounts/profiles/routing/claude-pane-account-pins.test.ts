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
  await new ClaudePaneAccountPins(root).note('daemon:pty/1', choice)
  // The daemon kept the pane running while the app restarted; nothing else remembers its pin.
  const restarted = new ClaudePaneAccountPins(root)
  await restarted.loaded
  expect(restarted.pin('daemon:pty/1')).toEqual(choice)
  expect(restarted.pinnedPtyIds()).toEqual(['daemon:pty/1'])
  await restarted.forget('daemon:pty/1')
  const after = new ClaudePaneAccountPins(root)
  await after.loaded
  expect(after.pin('daemon:pty/1')).toBeUndefined()
})

it('still counts a pane pinned when its saved pin is unreadable', async () => {
  const root = pinsRoot()
  mkdirSync(join(root, 'panes'), { recursive: true })
  writeFileSync(join(root, 'panes', 'pty-2'), 'not a request/')
  const pins = new ClaudePaneAccountPins(root)
  await pins.loaded
  expect(pins.pin('pty-2')).toBeDefined()
})
