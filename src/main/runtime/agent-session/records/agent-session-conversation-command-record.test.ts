import { expect, it } from 'vitest'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { commitConversationClearRecord } from './agent-session-conversation-command-record'
import type { AgentSessionStoreState } from './agent-session-store-state'

it('keeps a chat pinned to its account through /clear', () => {
  const lease = {
    ...agentSessionLeaseFixture(),
    ownerProcess: null,
    claimStatus: 'released' as const
  }
  const accountChoice = { accountId: 'personal', source: 'explicit' } as const
  const record = { ...agentSessionRecordFixture(lease), accountChoice }
  const records = new Map([[record.sessionId, record]])
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a clear reads and writes only the records map.
  commitConversationClearRecord({ records } as unknown as AgentSessionStoreState, {
    sessionId: record.sessionId,
    fence: lease.runtimeFence,
    command: {
      command: 'clear',
      phase: 'committed',
      state: 'completed',
      operationId: 'op-1',
      callerKey: 'caller'
    },
    now: 5_000
  })
  expect(records.get(record.sessionId)?.providerHandleChain).toEqual([])
  expect(records.get(record.sessionId)?.accountChoice).toEqual(accountChoice)
})
