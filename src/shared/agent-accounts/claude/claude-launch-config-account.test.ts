import { expect, it } from 'vitest'
import { resolveResumeLaunchRecipe } from '../../agent-launch/choices/resume-launch-recipe'
import {
  claudePtyAccountPin,
  withClaudeLaunchConfigAccountPin
} from './claude-launch-config-account'

it("reads a running agent pane's pin from its own recipe once its saved resume result is gone", () => {
  const recipe = withClaudeLaunchConfigAccountPin(
    { agentArgs: '--model opus', agentEnv: { FOO: '1' } },
    { ORCA_CLAUDE_ACCOUNT_ID: 'explicit:personal' }
  )
  expect(recipe.agentEnv.FOO).toBe('1')
  // The first Claude hook clears savedTerminalLaunchResult; the switch must still see the pin.
  expect(claudePtyAccountPin({ launchConfig: recipe })).toEqual({
    accountId: 'personal',
    source: 'explicit'
  })
  expect(claudePtyAccountPin({ launchConfig: null })).toBeUndefined()
  // A restart or resume relaunches from the recipe, so its spawn asks for the same account.
  expect(resolveResumeLaunchRecipe(recipe, 'claude', null).agentEnv.ORCA_CLAUDE_ACCOUNT_ID).toBe(
    'explicit:personal'
  )
})
