import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isTerminalLeafId } from '../../../../shared/workspace-layout/stable-pane-id'
import {
  decodeAgentAccountRequest,
  encodeAgentAccountRequest,
  UNREADABLE_AGENT_ACCOUNT_ID,
  type AgentAccountChoice
} from '../../../../shared/agent-accounts/agent-account-choice'

/**
 * Which live panes were spawned pinned to a Claude account, by PTY id. A global switch reads it to
 * leave those panes alone; it is kept on disk because a daemon keeps panes running across an app
 * restart, and nothing else in a plain shell remembers its pin.
 */
export class ClaudePaneAccountPins {
  private readonly pins = new Map<string, AgentAccountChoice>()
  private readonly directory: string
  private readonly savedDirectory: string
  private writes: Promise<unknown> = Promise.resolve()
  readonly loaded: Promise<void>

  constructor(pinsRoot: string) {
    this.directory = join(pinsRoot, 'panes')
    this.savedDirectory = join(pinsRoot, 'saved-panes')
    this.loaded = this.load()
  }

  pin(ptyId: string): AgentAccountChoice | undefined {
    return this.pins.get(ptyId)
  }

  pinnedPtyIds(): string[] {
    return [...this.pins.keys()]
  }

  note(ptyId: string, choice: AgentAccountChoice): Promise<void> {
    this.pins.set(ptyId, choice)
    return this.queue(async () => {
      await mkdir(this.directory, { recursive: true, mode: 0o700 })
      await writeFile(this.fileOf(ptyId), `${encodeAgentAccountRequest(choice)}\n${ptyId}`, {
        mode: 0o600
      })
    })
  }

  forget(ptyId: string): Promise<void> {
    if (!this.pins.delete(ptyId)) {
      return Promise.resolve()
    }
    return this.queue(() => rm(this.fileOf(ptyId), { force: true }))
  }

  /** Outlives the pane's process, so a shell restarted, slept or cold-restored in the same pane
   *  starts on the account it first ran on. Keyed by leaf: a pane moved to another tab keeps it. */
  savePaneAccount(leafId: string | undefined, choice: AgentAccountChoice): Promise<void> {
    return leafId
      ? this.queue(async () => {
          await mkdir(this.savedDirectory, { recursive: true, mode: 0o700 })
          await writeFile(this.savedFileOf(leafId), encodeAgentAccountRequest(choice), {
            mode: 0o600
          })
        })
      : Promise.resolve()
  }

  async savedPaneAccount(leafId: string | undefined): Promise<AgentAccountChoice | undefined> {
    // An unproven leaf names no file here; only a real one was ever saved.
    if (!leafId || !isTerminalLeafId(leafId)) {
      return undefined
    }
    await this.writes
    const text = await readFile(this.savedFileOf(leafId), 'utf8').catch((error: unknown) => {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return undefined
      }
      throw error
    })
    return text === undefined ? undefined : (decodeAgentAccountRequest(text) ?? UNREADABLE_CHOICE)
  }

  forgetSavedPane(leafId: string): Promise<void> {
    return this.queue(() => rm(this.savedFileOf(leafId), { force: true }))
  }

  private savedFileOf(leafId: string): string {
    return join(this.savedDirectory, encodeURIComponent(leafId))
  }

  /** Hashed: a PTY id holds its worktree's path, which can outgrow a file name. */
  private fileOf(ptyId: string): string {
    return join(this.directory, createHash('sha256').update(ptyId).digest('hex'))
  }

  /** In order, so a forget never lands before the note it undoes. */
  private queue(write: () => Promise<unknown>): Promise<void> {
    const next = this.writes.then(write)
    this.writes = next.catch((error: unknown) =>
      console.warn('[claude-profile] Pane account pin write failed:', error)
    )
    return next.then(() => undefined)
  }

  private async load(): Promise<void> {
    const names = await readdir(this.directory).catch(() => [])
    for (const name of names) {
      const text = await readFile(join(this.directory, name), 'utf8').catch(() => '')
      const end = text.indexOf('\n')
      const ptyId = text.slice(end + 1)
      // A pane noted while this read ran is newer than its file; one this build can't read still
      // counts as pinned, so a switch leaves it alone.
      if (end !== -1 && ptyId && !this.pins.has(ptyId)) {
        this.pins.set(ptyId, decodeAgentAccountRequest(text.slice(0, end)) ?? UNREADABLE_CHOICE)
      }
    }
  }
}

const UNREADABLE_CHOICE: AgentAccountChoice = {
  accountId: UNREADABLE_AGENT_ACCOUNT_ID,
  source: 'explicit'
}
