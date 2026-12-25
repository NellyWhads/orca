// FORK-ONLY (NellyWhads/orca fork-main), never upstream.
import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, sep } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { isForkIdentityActive } from '../../shared/fork-identity/f-orca-identity'

// Until the first look answers, the user's file is left alone. Each use looks again for the next one.
let officialHasHooks = true
function lookForOfficialHooks(): void {
  access(join(homedir(), '.orca', 'agent-hooks')).then(
    () => (officialHasHooks = true),
    () => (officialHasHooks = false)
  )
}
if (isForkIdentityActive()) {
  lookForOfficialHooks()
}

/**
 * True for a file in the user's own agent folders while the official Orca keeps hooks on this machine.
 * A plugin already there reports to whichever app started the agent, so it stays, whoever wrote it.
 */
export function leavesUserAgentFile(path: string): boolean {
  if (!isForkIdentityActive() || path.startsWith(getAppEnvironment().getPath('userData') + sep)) {
    return false
  }
  lookForOfficialHooks()
  return officialHasHooks
}
