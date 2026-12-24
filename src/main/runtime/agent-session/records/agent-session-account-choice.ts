import type { AgentAccountChoice } from '../../../../shared/agent-accounts/agent-account-choice'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import type { AgentSessionRecordStore } from './agent-session-record-store'

export type AccountChoiceCommand = {
  kind: 'account-choice'
  accountChoice: AgentAccountChoice | null
  now: number
}

export function applyAccountChoice(
  record: AgentSessionRecord,
  command: AccountChoiceCommand
): AgentSessionRecord {
  const { accountChoice: _previous, ...without } = record
  return command.accountChoice
    ? { ...without, accountChoice: command.accountChoice, updatedAt: command.now }
    : { ...without, updatedAt: command.now }
}

/** Pins every later launch of this session to one account; null makes it follow the selection. */
export function setAgentSessionAccountChoice(
  store: Pick<AgentSessionRecordStore, 'updateRecord'>,
  sessionId: string,
  accountChoice: AgentAccountChoice | null
): Promise<AgentSessionRecord> {
  return store.updateRecord(sessionId, { kind: 'account-choice', accountChoice, now: Date.now() })
}
