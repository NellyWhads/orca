import { expect, it } from 'vitest'
import {
  decodeAgentAccountRequest,
  encodeAgentAccountRequest,
  readStoredAgentAccountChoice,
  UNREADABLE_AGENT_ACCOUNT_ID
} from './agent-account-choice'

it('reads back the account a spawn requested, and pins an unknown source as explicit', () => {
  const choice = { accountId: 'a1b2-c3_d4', source: 'selection' } as const
  expect(decodeAgentAccountRequest(encodeAgentAccountRequest(choice))).toEqual(choice)
  expect(decodeAgentAccountRequest('a1b2')).toEqual({ accountId: 'a1b2', source: 'explicit' })
  expect(decodeAgentAccountRequest('pin:a1b2')).toEqual({ accountId: 'a1b2', source: 'explicit' })
  for (const value of [undefined, '', 'explicit:', 'explicit:../a1b2', 'a/b', 'explicit:a:b']) {
    expect(decodeAgentAccountRequest(value)).toBeUndefined()
  }
})

it('never lets an unreadable stored choice fall back to the selection', () => {
  expect(readStoredAgentAccountChoice(undefined)).toBeUndefined()
  expect(readStoredAgentAccountChoice({ accountId: 'a1b2', source: 'future' })).toEqual({
    accountId: 'a1b2',
    source: 'explicit'
  })
  for (const value of ['a1b2', { accountId: '../x', source: 'explicit' }, {}]) {
    expect(readStoredAgentAccountChoice(value)).toEqual({
      accountId: UNREADABLE_AGENT_ACCOUNT_ID,
      source: 'explicit'
    })
  }
})
