import { expect, it } from 'vitest'
import { decodeAgentAccountRequest, encodeAgentAccountRequest } from './agent-account-choice'

it('reads back the account and source a spawn requested, and nothing malformed', () => {
  const choice = { accountId: 'a1b2-c3_d4', source: 'selection' } as const
  expect(decodeAgentAccountRequest(encodeAgentAccountRequest(choice))).toEqual(choice)
  expect(decodeAgentAccountRequest('a1b2')).toEqual({ accountId: 'a1b2', source: 'explicit' })
  for (const value of [undefined, '', 'pin:a1b2', 'explicit:', 'explicit:../a1b2', 'a/b']) {
    expect(decodeAgentAccountRequest(value)).toBeUndefined()
  }
})
