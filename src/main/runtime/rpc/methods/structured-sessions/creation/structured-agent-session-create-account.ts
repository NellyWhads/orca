import type { AgentAccountChoice } from '../../../../../../shared/agent-accounts/agent-account-choice'
import { agentSessionRefusalError } from '../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { getClaudeProfileRouter } from '../../../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { requireClaudeWorkspaceDefaultChoice } from '../../../../../../shared/agent-accounts/claude/claude-workspace-account-defaults'
import type { OrcaRuntimeService } from '../../../../orca-runtime'
import type { PreparedStructuredAgentSessionCreate } from './structured-agent-session-create'

/** A chat created on its own account: only a saved Claude account on this computer, at rest. */
export function structuredCreateAccountChoice(
  agent: string,
  accountId: string | undefined
): AgentAccountChoice | undefined {
  if (accountId === undefined) {
    return undefined
  }
  const saved = getClaudeProfileRouter()?.savedAccount(accountId)
  if (agent !== 'claude' || !saved || saved.managedAuthRuntime === 'wsl') {
    throw agentSessionRefusalError('agent_session_operation_invalid', {
      reason: 'requestMalformed'
    })
  }
  return { accountId, source: 'explicit' }
}

/** Founds the record already pinned, so no launch and no failure after the create can leave it
 *  following the selection. A fork runs where its source runs, so it keeps the source's pin unless
 *  it names its own; any other Claude chat without one takes its project's default account, and
 *  refuses when that was removed. */
export function withCreateAccountPin(
  prepared: PreparedStructuredAgentSessionCreate,
  requested: AgentAccountChoice | undefined,
  forkFrom: string | undefined,
  readSettings: () => Parameters<typeof requireClaudeWorkspaceDefaultChoice>[0],
  projectName: (repoId: string) => string | undefined
): PreparedStructuredAgentSessionCreate {
  const { attachParams, host } = prepared
  const inherited = forkFrom ? host.deps.store.getRecord(forkFrom)?.accountChoice : undefined
  // An inherited pin is checked now, so a fork of a chat whose account is gone refuses at create.
  if (!requested && inherited) {
    structuredCreateAccountChoice(attachParams.agent, inherited.accountId)
  }
  // The pin is founded with the record, so even a create that starts at once (an older client's)
  // takes the default. A WSL chat runs its guest's sign-in, so a default leaves it on its selection.
  const takesDefault =
    !requested &&
    !forkFrom &&
    attachParams.provider === 'claude' &&
    attachParams.location.wslDistro === null
  const choice =
    requested ??
    inherited ??
    (takesDefault
      ? requireClaudeWorkspaceDefaultChoice(
          readSettings(),
          attachParams.location.workspaceId,
          projectName,
          (message, removedDefaultAccount) =>
            agentSessionRefusalError(
              'agent_session_operation_invalid',
              { reason: 'claudeAccountFolderMissing', removedDefaultAccount },
              message
            )
        )
      : undefined)
  if (!choice) {
    return prepared
  }
  if (attachParams.location.wslDistro !== null) {
    throw agentSessionRefusalError('agent_session_operation_invalid', {
      reason: 'requestMalformed'
    })
  }
  return { ...prepared, attachParams: { ...attachParams, accountChoice: choice } }
}

/** `withCreateAccountPin` against this host's saved defaults and projects. */
export function foundOnAccount(
  runtime: Pick<OrcaRuntimeService, 'requireStore'>,
  prepared: PreparedStructuredAgentSessionCreate,
  requested: AgentAccountChoice | undefined,
  forkFrom?: string
): PreparedStructuredAgentSessionCreate {
  return withCreateAccountPin(
    prepared,
    requested,
    forkFrom,
    () => runtime.requireStore().getSettings(),
    (repoId) => runtime.requireStore().getRepo(repoId)?.displayName
  )
}
