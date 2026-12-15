import { expect, it, onTestFinished, vi } from 'vitest'
import { createAgentModelCatalogService } from './agent-model-catalog-service'
import { AgentModelCatalogStore } from './agent-model-catalog-store'

// An on-demand agent (OpenClaude) lists through its provider, so a picker read must not start it before a chat.
function onDemandHarness(hasChat: boolean) {
  const run = vi.fn(async () => ({
    models: [{ id: 'provider-model', label: 'provider-model', isDefault: true, efforts: [] }],
    origin: 'probe' as const,
    complete: true,
    configured: {}
  }))
  const service = createAgentModelCatalogService({
    store: new AgentModelCatalogStore(),
    getConversation: () => undefined,
    getRecord: () => undefined,
    drivesRecord: () => true,
    resolveAccountHome: async () => ({ variable: 'OPENCLAUDE_CONFIG_DIR', path: '/oc' }),
    listsOnDemand: new Set(['openclaude']),
    hasChatRecords: () => hasChat,
    probes: {
      openclaude: Object.assign(vi.fn(), {
        resolve: async () => ({ identity: 'openclaude', run })
      })
    }
  })
  onTestFinished(() => service.stop())
  return { service, run }
}

// The wire read resolves the reader's records first; a plain read derives them.
const recordless = { record: undefined, scoped: undefined, savedOnly: false, live: false }

it('lists an on-demand agent’s models only once it has a chat', async () => {
  const unused = onDemandHarness(false)
  await unused.service.read({ agent: 'openclaude', waitForListing: true })
  await unused.service.read({ agent: 'openclaude', waitForListing: true, records: recordless })
  expect(unused.run).not.toHaveBeenCalled()

  const used = onDemandHarness(true)
  expect(await used.service.read({ agent: 'openclaude', waitForListing: true })).toMatchObject({
    models: [{ id: 'provider-model' }]
  })
  expect(used.run).toHaveBeenCalledOnce()
})
