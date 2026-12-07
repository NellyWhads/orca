import { expect, it, vi } from 'vitest'
import type { RpcClient } from '../../../transport/rpc/rpc-client-contract'
import { createMobileStructuredAgentSession } from './mobile-structured-agent-session-launch'

it('says why a chat on a removed project default was refused, not that it is unconfirmed', async () => {
  const notice = 'The default Claude account for orca, me@personal.example, was removed.'
  // A host's reply as it sends it: refused before it created anything.
  const refusal = {
    code: 'agent_session_operation_invalid',
    message: notice,
    details: {
      reason: 'claudeAccountFolderMissing',
      removedDefaultAccount: { project: 'orca', account: 'me@personal.example' }
    },
    createAttemptRefusedBeforeCommit: true
  }
  const sendRequest = vi.fn(async (method: string) => ({
    id: 'reply',
    ok: true,
    result: method === 'agentSession.createSupport' ? { supported: true } : { ok: false, refusal }
  }))
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the create only sends requests.
  const client = { sendRequest } as unknown as RpcClient
  await expect(
    createMobileStructuredAgentSession(client, 'repo::/checkouts/orca', 'claude')
  ).resolves.toMatchObject({
    kind: 'failed',
    message: notice,
    refusal: { details: refusal.details }
  })
})
