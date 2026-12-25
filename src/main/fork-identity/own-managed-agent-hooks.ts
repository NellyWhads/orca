// FORK-ONLY (NellyWhads/orca fork-main), never upstream.
import { readFile } from 'node:fs/promises'
import type { AgentHookInstallStatus } from '../../shared/agent-hook-listener/configuration/agent-hook-types'
import {
  isForkIdentityActive,
  orcaHomeStateDirName
} from '../../shared/fork-identity/f-orca-identity'
import type { HookInstallAgent } from '../../shared/telemetry/schemas/telemetry-daemon-event-schemas'
import {
  MANAGED_AGENT_HOOK_STATUS_READERS,
  runInstaller
} from '../agent-hooks/installation/managed-agent-hook-registry'
import { errorStatus } from '../agent-hooks/installation/managed-agent-hook-status-report'
import { parseHooksJsonText } from '../agent-hooks/installation/configuration/hooks-json-read'
import { writeHooksJsonAsync } from '../agent-hooks/installation/configuration/hooks-json-write-async'
import { removeManagedHooks, removeManagedStatusLine } from '../claude/hooks/hook-settings'
import { editingOwnEntries, isSharedHookPlugin, officialHookStatus } from './official-agent-hooks'

export { editingOwnEntries }

type HookEdit = () => AgentHookInstallStatus | Promise<AgentHookInstallStatus>

function statusReader(agent: HookInstallAgent): HookEdit {
  const read = MANAGED_AGENT_HOOK_STATUS_READERS.find(([candidate]) => candidate === agent)?.[1]
  return read ?? (() => errorStatus(agent, new Error(`No hook status for ${agent}`)))
}

export async function readStatus(agent: HookInstallAgent): Promise<AgentHookInstallStatus> {
  const read = statusReader(agent)
  return (await officialHookStatus(read)) ?? (await read())
}

/** The official Orca doesn't recognize F-Orca's Claude-style entries, so it adds its own beside them. */
async function dropOwnJsonEntries(configPath: string): Promise<void> {
  const raw = await readFile(configPath, 'utf8').catch(() => '')
  const own = new RegExp(
    `\\${orcaHomeStateDirName()}[\\\\/]+agent-hooks[\\\\/]+([\\w-]+\\.sh)`,
    'g'
  )
  const scripts = new Set([...raw.matchAll(own)].map((match) => match[1]))
  const before = scripts.size > 0 ? parseHooksJsonText(raw) : null
  if (!before) {
    return
  }
  const after = editingOwnEntries(() =>
    [...scripts].reduce((config, script) => {
      const hooks = removeManagedHooks(config, script).config
      return removeManagedStatusLine(hooks, script).config
    }, before)
  )
  await writeHooksJsonAsync(configPath, after, { expectedRaw: raw })
}

/** Installs this app's hooks unless the official Orca's already cover the agent. */
export async function installWhereNotOfficial(
  ...args: Parameters<typeof runInstaller>
): Promise<AgentHookInstallStatus> {
  const official = isForkIdentityActive()
    ? await officialHookStatus(statusReader(args[0][0])).catch(() => null)
    : null
  if (!official) {
    return editingOwnEntries(() => runInstaller(...args))
  }
  await dropOwnJsonEntries(official.configPath).catch((error: unknown) =>
    console.error(`[agent-hooks] Failed to drop F-Orca's ${args[0][0]} hooks:`, error)
  )
  return official
}

/** Removes this app's own entries; a plugin file the official Orca may rely on stays. */
export async function remove(
  agent: HookInstallAgent,
  removeHooks: HookEdit
): Promise<AgentHookInstallStatus> {
  if (!isForkIdentityActive()) {
    return removeHooks()
  }
  const official = isSharedHookPlugin(agent) ? await officialHookStatus(statusReader(agent)) : null
  return official ?? (await editingOwnEntries(removeHooks))
}
