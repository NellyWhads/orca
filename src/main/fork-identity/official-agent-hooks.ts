// FORK-ONLY (NellyWhads/orca fork-main), never upstream.
// User-wide agent files hold one Orca's hooks, and each entry reports to whichever app started the
// agent. So F-Orca uses the official Orca's entries where they work, and adds its own only elsewhere.
import { AsyncLocalStorage } from 'node:async_hooks'
import { access, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AgentHookInstallStatus } from '../../shared/agent-hook-listener/configuration/agent-hook-types'
import {
  isForkIdentityActive,
  orcaHomeStateDirName
} from '../../shared/fork-identity/f-orca-identity'

const OFFICIAL_SCRIPT = /[\\/]\.orca[\\/]+agent-hooks[\\/]+([\w.-]+)/g
const officialScripts = (): string => join(homedir(), '.orca', 'agent-hooks')
const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false
  )

const ownEntriesOnly = new AsyncLocalStorage<true>()

/** Runs an edit of a user-wide agent file so that it changes F-Orca's own entries only. */
export function editingOwnEntries<T>(edit: () => T): T {
  return isForkIdentityActive() ? ownEntriesOnly.run(true, edit) : edit()
}

/** Home folders whose hook entries count as Orca's; a private copy of the user's file may hold either app's. */
export function hookEntryStateDirs(): string[] {
  const own = orcaHomeStateDirName()
  return own === '.orca' || ownEntriesOnly.getStore() ? [own] : [own, '.orca']
}

/** False for an official entry while F-Orca edits a user-wide file: there it is not ours to change. */
export function mayChangeHookScriptEntry(entry: string): boolean {
  const official = /(?:^|\/)\.orca\/agent-hooks\//.test(entry)
  return !official || hookEntryStateDirs().includes('.orca')
}

export function officialOrcaHasHooks(): Promise<boolean> {
  return isForkIdentityActive() ? exists(officialScripts()) : Promise.resolve(false)
}

/** True when official entries in this file still have their script; an entry without one does nothing. */
export async function officialHooksServe(configPath: string): Promise<boolean> {
  if (!isForkIdentityActive()) {
    return false
  }
  const text = await readFile(configPath, 'utf8').catch(() => '')
  const names = new Set([...text.matchAll(OFFICIAL_SCRIPT)].map((match) => match[1]))
  const found = await Promise.all([...names].map((name) => exists(join(officialScripts(), name))))
  return found.includes(true)
}

type HookStatusRead = () => AgentHookInstallStatus | Promise<AgentHookInstallStatus>

// Amp and Hermes load a plugin file, which does not say which app wrote it.
export const isSharedHookPlugin = (agent: AgentHookInstallStatus['agent']): boolean =>
  agent === 'amp' || agent === 'hermes'

/** This agent's status when the official Orca's hooks already cover it, else null. */
export async function officialHookStatus(
  readStatus: HookStatusRead
): Promise<AgentHookInstallStatus | null> {
  if (!isForkIdentityActive()) {
    return null
  }
  const status = await readStatus()
  const serves = isSharedHookPlugin(status.agent)
    ? status.managedHooksPresent && (await officialOrcaHasHooks())
    : await officialHooksServe(status.configPath)
  return serves ? { ...status, state: 'installed', managedHooksPresent: true, detail: null } : null
}
