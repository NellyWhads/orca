import { expect, it, vi } from 'vitest'
import { formatOrcaSessionAddress } from '../../../../../../../shared/agent-session/identity/orca-session-address'
import { testOrcaSessionId } from '../../../../../../../shared/agent-session/identity/orca-session-address-test-fixture'
import { refuse } from '../../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { agentSessionConversationView } from '../../../../../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../../../../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import type { StructuredAgentSessionHost } from '../../../../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { setStructuredAgentSessionHost } from '../../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { OrchestrationSessionCaller } from '../../../../../orchestration/addressing/orchestration-caller-identity'
import '../../../../../orchestration/db/contract-constants'
import '../../../../../orchestration/db/messages/mailbox-routing-page'
import '../../../../../orchestration/db/dispatch-row-writer'
import '../../../../../orchestration/db/attempt-outcome-projection'
import { planWorkerFollowUp, startWorkerFollowUp } from '../../messaging/worker-follow-up'
import { createWorkerReleaseFixture, isStartReceipt } from '../release/worker-release.test-fixture'
import { startWorker } from '../worker-start-method'

const SESSION = testOrcaSessionId('7c2e9a41-5d3b-4f8e-a61c-2b9d0e4f7a13')
const ADDRESS = formatOrcaSessionAddress(SESSION)
const WORKSPACE = 'repo::worktree'

function account(id: string, email: string) {
  return {
    id,
    email,
    managedAuthPath: `/accounts/${id}`,
    authMethod: 'subscription-oauth' as const,
    createdAt: 1,
    updatedAt: 1,
    lastAuthenticatedAt: 1
  }
}

it.each([
  { name: 'the account selected at its start', requested: undefined, expected: 'personal' },
  { name: 'the account it was started with', requested: 'work@example.com', expected: 'work' }
])(
  'runs a follow-up to a finished Claude worker on $name after a switch',
  async ({ requested, expected }) => {
    const { db, runtime } = createWorkerReleaseFixture()
    const record = {
      ...agentSessionRecordFixture(agentSessionLeaseFixture({ sessionId: SESSION })),
      provider: 'claude'
    }
    const caller: OrchestrationSessionCaller = {
      address: ADDRESS,
      terminalHandle: null,
      paneKey: null,
      orcaSessionId: SESSION,
      sessionId: SESSION,
      workspaceId: WORKSPACE
    }
    const settings = {
      nativeChatPermissionMode: 'ask',
      nativeChatProviders: { claude: true },
      claudeManagedAccounts: [
        account('personal', 'me@example.com'),
        account('work', 'work@example.com')
      ],
      activeClaudeManagedAccountId: 'personal'
    }
    // The refused create leaves a settled Dispatch that a follow-up starts fresh.
    const create = vi.fn<StructuredAgentSessionHost['create']>().mockResolvedValue({
      ok: false,
      refusal: refuse(
        'agent_session_operation_invalid',
        { reason: 'requestMalformed' },
        'Test stops at chat creation.'
      )
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the stub supplies only the settings read by worker start and chat seeding.
    vi.spyOn(runtime, 'requireStore').mockReturnValue({ getSettings: () => settings } as never)
    vi.spyOn(runtime, 'getStructuredAgentSessionCreateSupport').mockResolvedValue({
      supported: true
    })
    vi.spyOn(runtime, 'ensureStructuredAgentSessionHost').mockResolvedValue()
    vi.spyOn(runtime, 'resolveStructuredAgentSessionCreateIntent').mockImplementation(
      async ({ envelope, agent: provider }) => ({
        envelope: { ...envelope, expectedRuntimeFence: null, payloadFingerprint: '' },
        provider,
        agent: provider,
        runtimeKind: 'native',
        location: { ...record.location, workspaceId: WORKSPACE },
        accountHome: record.accountHome,
        options: runtime.structuredAgentSessionLaunchSeedOptions(provider)
      })
    )
    const host = {
      create,
      captureAgentStartDestination: () => null,
      publishBackgroundTasks: () => {},
      reads: { childLaunchPermissionMode: () => undefined },
      deps: {
        adapter: {
          runningPermissionMode: () => undefined,
          permissionModeRequiresAcquisition: () => undefined
        },
        store: {
          getRecord: (id: string) => (id === SESSION ? record : null),
          getConversation: (id: string) =>
            id === SESSION ? agentSessionConversationView(record) : null,
          listConversations: () => [agentSessionConversationView(record)],
          getOperationRow: () => null
        },
        agents: { definition: () => ({}) }
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the stub ends the launch at host create and supplies the reads made before it.
    setStructuredAgentSessionHost(host as never)
    const startedAccount = (dispatchId: string): unknown =>
      JSON.parse(db.getWorkerDispatch(dispatchId)?.start_options ?? '{}').account
    try {
      const receipt = await startWorker(
        {
          from: ADDRESS,
          spec: 'Do work',
          agent: 'claude',
          ...(requested ? { account: requested } : {})
        },
        { runtime, orchestrationCaller: caller }
      )
      if (!isStartReceipt(receipt)) {
        throw new Error('Missing the first worker Dispatch')
      }
      expect(startedAccount(receipt.dispatchId)).toMatchObject({ accountId: expected })
      settings.activeClaudeManagedAccountId = expected === 'work' ? 'personal' : 'work'
      const plan = planWorkerFollowUp(db, receipt.dispatchId, 'dispatch')
      if (plan?.kind !== 'start') {
        throw new Error('Expected the finished worker to admit a follow-up')
      }
      const followUp = await startWorkerFollowUp({
        ctx: { runtime, orchestrationCaller: caller },
        db,
        plan,
        from: ADDRESS,
        message: { subject: 'Continue the work' }
      })
      expect(followUp).toMatchObject({ kind: 'started', receipt: { delivery: 'started_fresh' } })
      const followUpReceipt = followUp.kind === 'started' ? followUp.receipt : undefined
      if (!isStartReceipt(followUpReceipt)) {
        throw new Error('Missing the follow-up Dispatch')
      }
      expect(startedAccount(followUpReceipt.dispatchId)).toMatchObject({ accountId: expected })
    } finally {
      setStructuredAgentSessionHost(null)
      db.close()
      vi.restoreAllMocks()
    }
  }
)
