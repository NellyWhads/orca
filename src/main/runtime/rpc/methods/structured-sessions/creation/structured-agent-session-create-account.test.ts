import { isAgentSessionRefusalError } from '../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { afterEach, expect, it } from 'vitest'
import type { AgentAccountChoice } from '../../../../../../shared/agent-accounts/agent-account-choice'
import type { ClaudeProfileRouter } from '../../../../../claude-accounts/profiles/routing/claude-profile-router'
import { installClaudeProfileRouter } from '../../../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import type { PreparedStructuredAgentSessionCreate } from './structured-agent-session-create'
import {
  structuredCreateAccountChoice,
  withCreateAccountPin
} from './structured-agent-session-create-account'

const PERSONAL: AgentAccountChoice = { accountId: 'personal', source: 'explicit' }
const WORK: AgentAccountChoice = { accountId: 'work', source: 'explicit' }
const NO_DEFAULTS = () => ({})
const PROJECT_NAME = () => 'orca'

afterEach(() => installClaudeProfileRouter(undefined))

function prepared(saved: string[], source?: AgentAccountChoice, wslDistro: string | null = null) {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a create's pin reads only savedAccount.
  const router = {
    savedAccount: (id: string) => (saved.includes(id) ? { id } : undefined)
  } as unknown as ClaudeProfileRouter
  installClaudeProfileRouter(router)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the pin reads only these fields.
  return {
    host: {
      deps: { store: { getRecord: () => (source ? { accountChoice: source } : undefined) } }
    },
    attachParams: { agent: 'claude', location: { wslDistro } },
    tab: null
  } as unknown as PreparedStructuredAgentSessionCreate
}

it('founds a fork on its source account unless it names its own', () => {
  const fork = withCreateAccountPin(
    prepared(['personal', 'work'], PERSONAL),
    undefined,
    'source',
    NO_DEFAULTS,
    PROJECT_NAME
  )
  expect(fork.attachParams.accountChoice).toEqual(PERSONAL)
  const named = withCreateAccountPin(
    prepared(['personal', 'work'], PERSONAL),
    WORK,
    'source',
    NO_DEFAULTS,
    PROJECT_NAME
  )
  expect(named.attachParams.accountChoice).toEqual(WORK)
  expect(
    withCreateAccountPin(prepared([]), undefined, undefined, NO_DEFAULTS, PROJECT_NAME).attachParams
      .accountChoice
  ).toBe(undefined)
})

it('refuses at create a fork whose source account is gone, and any pin in WSL', () => {
  expect(() =>
    withCreateAccountPin(
      prepared(['work'], PERSONAL),
      undefined,
      'source',
      NO_DEFAULTS,
      PROJECT_NAME
    )
  ).toThrow()
  expect(() =>
    withCreateAccountPin(
      prepared(['personal'], undefined, 'Ubuntu'),
      PERSONAL,
      undefined,
      NO_DEFAULTS,
      PROJECT_NAME
    )
  ).toThrow()
})

it('names only a saved host Claude account, the check setAccount and create share', () => {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the check reads only savedAccount.
  const router = {
    savedAccount: (id: string) =>
      id === 'guest' ? { id, managedAuthRuntime: 'wsl' } : id === 'personal' ? { id } : undefined
  } as unknown as ClaudeProfileRouter
  installClaudeProfileRouter(router)
  expect(structuredCreateAccountChoice('claude', 'personal')).toEqual(PERSONAL)
  expect(structuredCreateAccountChoice('claude', undefined)).toBeUndefined()
  for (const [agent, id] of [
    ['claude', 'guest'],
    ['claude', 'gone'],
    ['codex', 'personal']
  ]) {
    expect(() => structuredCreateAccountChoice(agent, id)).toThrow()
  }
})

it("founds an older client's chat, which starts at once, on its project's default", () => {
  const create = prepared(['personal'])
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the default reads only these fields.
  const older = {
    ...create,
    attachParams: {
      ...create.attachParams,
      provider: 'claude',
      location: { wslDistro: null, workspaceId: 'public-repo::/checkouts/public' }
    },
    atRest: undefined
  } as unknown as PreparedStructuredAgentSessionCreate
  let saved = [{ id: 'personal' }]
  const settings = () => ({
    claudeAccountDefaultsByRepo: { 'public-repo': 'personal' },
    claudeAccountDefaultNames: { personal: 'me@example.com' },
    claudeManagedAccounts: saved
  })
  expect(
    withCreateAccountPin(older, undefined, undefined, settings, PROJECT_NAME).attachParams
      .accountChoice
  ).toEqual({ accountId: 'personal', source: 'workspace' })
  // Once that account is removed, a new chat refuses by name; one that names its own still starts.
  saved = [{ id: 'work' }]
  let refusal: unknown
  try {
    withCreateAccountPin(older, undefined, undefined, settings, PROJECT_NAME)
  } catch (error) {
    refusal = isAgentSessionRefusalError(error) ? error.refusal : error
  }
  expect(refusal).toMatchObject({
    details: { removedDefaultAccount: { project: 'orca', account: 'me@example.com' } }
  })
  expect(
    withCreateAccountPin(older, WORK, undefined, settings, PROJECT_NAME).attachParams.accountChoice
  ).toEqual(WORK)
})
