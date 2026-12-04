import type { AgentAccountChoice } from '../../../../../../shared/agent-accounts/agent-account-choice'
import { agentSessionRefusalError } from '../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { getClaudeProfileRouter } from '../../../../../claude-accounts/profiles/routing/claude-profile-installed-router'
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
 *  it names its own. */
export function withCreateAccountPin(
  prepared: PreparedStructuredAgentSessionCreate,
  requested: AgentAccountChoice | undefined,
  forkFrom: string | undefined
): PreparedStructuredAgentSessionCreate {
  const { attachParams, host } = prepared
  const inherited = forkFrom ? host.deps.store.getRecord(forkFrom)?.accountChoice : undefined
  // An inherited pin is checked now, so a fork of a chat whose account is gone refuses at create.
  if (!requested && inherited) {
    structuredCreateAccountChoice(attachParams.agent, inherited.accountId)
  }
  const choice = requested ?? inherited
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
