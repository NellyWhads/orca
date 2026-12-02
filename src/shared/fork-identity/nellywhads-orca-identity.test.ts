import { createRequire } from 'node:module'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  computerUseBundleId,
  FORK_COMPUTER_USE_BUNDLE_ID,
  macCliCommandName,
  macHelperAppName
} from './nellywhads-orca-identity'

const packaging = createRequire(import.meta.url)(
  '../../../config/fork-identity/nellywhads-orca-identity.cjs'
)

describe('NellyWhads Orca helper identity', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('names every nested helper and the CLI shim apart from the official Orca', () => {
    vi.stubEnv('ORCA_FORK_IDENTITY_IN_TESTS', '1')
    expect(macHelperAppName('Orca Agents')).toBe('NellyWhads Orca Agents')
    expect(macCliCommandName()).toBe('orca-nellywhads')
    expect(computerUseBundleId('com.stablyai.orca.computer-use')).toBe(
      'local.nellywhads.orca.computer-use'
    )
  })

  it('keeps the runtime names in step with what packaging writes', () => {
    vi.stubEnv('ORCA_FORK_IDENTITY_IN_TESTS', '1')
    for (const name of [
      'Orca Agents',
      'Orca Computer Use',
      'Orca Menu Bar',
      'Orca Terminal Host'
    ]) {
      expect(macHelperAppName(name)).toBe(packaging.forkHelperAppName(name))
    }
    expect(packaging.FORK_COMPUTER_USE_BUNDLE_ID).toBe(FORK_COMPUTER_USE_BUNDLE_ID)
    expect(packaging.FORK_MENU_BAR_BUNDLE_ID).toBe('local.nellywhads.orca.menu-bar')
  })

  it('keeps upstream names under upstream unit tests', () => {
    expect(macHelperAppName('Orca Agents')).toBe('Orca Agents')
    expect(macCliCommandName()).toBe('orca')
  })
})
