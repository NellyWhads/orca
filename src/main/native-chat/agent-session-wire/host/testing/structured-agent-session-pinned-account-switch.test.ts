import { expect, it } from 'vitest'
import type {
  AutomaticSwitchAdapter,
  AutomaticSwitchProvider
} from '../../../../providers/accounts/automatic-switch-adapter'
import { ACP_LAUNCH_SPECS } from '../../../../acp/launch/acp-launch-registry'
import { acpStructuredAgentDefinition } from '../../../../acp/session/acp-structured-agent-definitions'
import { structuredAgentsDeclaringNothing } from '../../providers/testing/structured-agent-session-adapter-router.test-fixture'
import { readTestJournalSnapshot } from '../../../agent-session-journal/journal-observation.test-support'
import {
  HOST_TEST_NOW as NOW,
  HOST_TEST_SESSION as SESSION
} from './structured-agent-session-host-test-data.test-fixture'
import { createQueuedMessageTestRig } from './structured-agent-session-queued-message-rig.test-fixture'
import { eventually } from './structured-agent-session-queued-message-rig-provider.test-fixture'
import { appendUsageLimitedTurn } from './structured-agent-session-usage-limited-turn.test-fixture'

it('never switches the selected account for a chat pinned to its own, and says why it waits', async () => {
  const openCodeSpec = ACP_LAUNCH_SPECS.find((spec) => spec.agent === 'opencode')!
  const profileId = '11111111-1111-4111-8111-111111111111'
  const home = {
    kind: 'opencode' as const,
    locator: { kind: 'managed' as const, managedProfileId: profileId }
  }
  let switches = 0
  let rig: Awaited<ReturnType<typeof createQueuedMessageTestRig>> | undefined
  try {
    rig = await createQueuedMessageTestRig({
      hostDeps: {
        agents: structuredAgentsDeclaringNothing([acpStructuredAgentDefinition(openCodeSpec)])
      },
      attach: {
        provider: 'opencode',
        agent: 'opencode',
        providerHandle: undefined,
        accountHome: home,
        accountChoice: { accountId: profileId, source: 'explicit' }
      },
      acquiredAccountHome: () => home,
      accountKey: () => profileId,
      now: () => NOW + 1,
      usageLimitAutoContinue: {
        isAccountSwitchingEnabled: () => true,
        isEnabled: () => false,
        isWorkspaceAsleep: () => false,
        subscribe: () => () => {},
        accountLabel: () => ({ label: 'personal@example.test' }),
        automaticSwitchAdapters: new Map<AutomaticSwitchProvider, AutomaticSwitchAdapter>([
          [
            'opencode',
            {
              provider: 'opencode',
              label: 'OpenCode',
              after: () => 0,
              idle: () => true,
              stateKey: () => 'v1',
              switch: async (request) => {
                switches += 1
                const trigger = request.cuts[0]
                return trigger ? request.commitAtCut(trigger, async () => trigger) : undefined
              }
            }
          ]
        ])
      }
    })
    const { host, store } = rig
    await eventually(() =>
      expect(host.collaboratorsForTests().sessions.get(SESSION)?.child?.phase).toBe('ready')
    )
    expect(store.getRecord(SESSION)?.accountChoice?.accountId).toBe(profileId)
    await host.setSessionTabVisibility(SESSION, true)
    const { journal } = await host.conversation(SESSION)
    await appendUsageLimitedTurn(journal, {
      resetsAt: NOW + 60 * 60_000,
      fence: store.getRecord(SESSION)!.lease.runtimeFence
    })

    await host.usageLimitContinue.tick()
    await host.usageLimitContinue.tick()

    expect(switches).toBe(0)
    await eventually(async () => {
      const snapshot = await readTestJournalSnapshot(journal)
      const notes = snapshot.items.filter(
        (item) =>
          item.body.kind === 'status' &&
          item.body.text ===
            "Not switched: this chat is pinned to personal@example.test. It continues when that account's usage resets, or choose another account from the chat header."
      )
      expect(notes).toHaveLength(1)
    })
  } finally {
    await rig?.dispose()
  }
})
