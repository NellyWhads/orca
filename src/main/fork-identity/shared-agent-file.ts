// FORK-ONLY (NellyWhads/orca fork-main), never upstream.
import { sep } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { ownsUserWideAgentHooks } from '../../shared/fork-identity/f-orca-identity'

/**
 * True for a file in the user's own agent folders, not in a profile this app keeps in its userData.
 * A plugin already there reports to whichever app started the agent, so it stays, whoever wrote it.
 */
export function leavesUserAgentFile(path: string): boolean {
  return (
    !ownsUserWideAgentHooks() && !path.startsWith(getAppEnvironment().getPath('userData') + sep)
  )
}
