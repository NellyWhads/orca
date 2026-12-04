import type { AgentAccountChoice } from '../../../../shared/agent-accounts/agent-account-choice'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import type { AgentSessionRecordStore } from './agent-session-record-store'

/** Pins every later launch of this session to one account; null makes it follow the selection. */
export function setAgentSessionAccountChoice(
  store: Pick<AgentSessionRecordStore, 'updateRecord'>,
  sessionId: string,
  accountChoice: AgentAccountChoice | null
): Promise<AgentSessionRecord> {
  return store.updateRecord(sessionId, { kind: 'account-choice', accountChoice, now: Date.now() })
}
