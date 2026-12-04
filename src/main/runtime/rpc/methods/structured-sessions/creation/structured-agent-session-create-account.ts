import type { AgentAccountChoice } from '../../../../../../shared/agent-accounts/agent-account-choice'
import { agentSessionRefusalError } from '../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { getClaudeProfileRouter } from '../../../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import type { PreparedStructuredAgentSessionCreate } from './structured-agent-session-create'
import { setAgentSessionAccountChoice } from '../../../../agent-session/records/agent-session-account-choice'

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

/** Pins the record before its first message can start the agent, and once more after the create
 *  in case none was sent. A create that would start the agent at once cannot be pinned first. A
 *  fork runs where its source runs, so it keeps the source's pin unless it names its own. */
export function withCreateAccountPin(
  prepared: PreparedStructuredAgentSessionCreate,
  requested: AgentAccountChoice | undefined,
  forkFrom: string | undefined
): { prepared: PreparedStructuredAgentSessionCreate; pin: () => Promise<void> } {
  const { atRest, attachParams, host } = prepared
  const choice =
    requested ?? (forkFrom ? host.deps.store.getRecord(forkFrom)?.accountChoice : undefined)
  if (!choice) {
    return { prepared, pin: async () => {} }
  }
  if (!atRest || attachParams.location.wslDistro !== null) {
    throw agentSessionRefusalError('agent_session_operation_invalid', {
      reason: 'requestMalformed'
    })
  }
  const pin = async (): Promise<void> => {
    await setAgentSessionAccountChoice(host.deps.store, attachParams.envelope.sessionId, choice)
  }
  const beforeFirstMessage = async (): Promise<void> => {
    await pin()
    await atRest.beforeFirstMessage?.()
  }
  return { prepared: { ...prepared, atRest: { ...atRest, beforeFirstMessage } }, pin }
}
