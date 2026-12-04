import { expect, it } from 'vitest'
import {
  claudeLaunchConfigAccountPin,
  withClaudeLaunchConfigAccountPin
} from './claude-launch-config-account'

it('keeps a pane pinned to its account in the recipe its restarts launch again', () => {
  const recipe = { agentArgs: '--model opus', agentEnv: { FOO: '1' } }
  expect(claudeLaunchConfigAccountPin(recipe)).toBeUndefined()
  const pinned = withClaudeLaunchConfigAccountPin(recipe, {
    ORCA_CLAUDE_ACCOUNT_ID: 'explicit:personal'
  })
  expect(pinned.agentEnv.FOO).toBe('1')
  expect(claudeLaunchConfigAccountPin(pinned)).toEqual({
    accountId: 'personal',
    source: 'explicit'
  })
  // Restarting from the saved recipe keeps the pin; a recipe without one follows the selection.
  expect(claudeLaunchConfigAccountPin(withClaudeLaunchConfigAccountPin(pinned, {}))).toEqual({
    accountId: 'personal',
    source: 'explicit'
  })
})
