import { createRequire } from 'node:module'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  computerUseBundleId,
  FORK_COMPUTER_USE_BUNDLE_ID,
  linuxDebPackageName,
  macCliCommandName,
  macHelperAppName,
  orcaHomeStateDirName
} from './f-orca-identity'

const packaging = createRequire(import.meta.url)(
  '../../../config/fork-identity/f-orca-identity.cjs'
)

describe('F-Orca helper identity', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('names every nested helper and the CLI shim apart from the official Orca', () => {
    vi.stubEnv('ORCA_FORK_IDENTITY_IN_TESTS', '1')
    expect(macHelperAppName('Orca Agents')).toBe('F-Orca Agents')
    expect(macCliCommandName()).toBe('f-orca')
    expect(linuxDebPackageName()).toBe('f-orca')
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
    expect(packaging.FORK_LINUX_PACKAGE_NAME).toBe(linuxDebPackageName())
  })

  it('keeps the ids that key NellyWhads Orca data, so an installed copy upgrades in place', () => {
    vi.stubEnv('ORCA_FORK_IDENTITY_IN_TESTS', '1')
    const config = packaging.applyFOrcaIdentity({ mac: {}, deb: {}, rpm: {} })
    expect(config.productName).toBe('F-Orca')
    expect(config.appId).toBe('local.nellywhads.orca')
    // userData folder and the safeStorage keychain item are named after this.
    expect(config.extraMetadata.name).toBe('nellywhads-orca')
    expect(orcaHomeStateDirName()).toBe('.orca-nellywhads')
    expect(packaging.FORK_LINUX_INSTALL_DIR).toBe('/opt/F-Orca')
    expect(config.deb.packageName).toBe('f-orca')
    expect(config.rpm.packageName).toBe('f-orca')
  })

  it('packages a server template only when it can set up Linux x64 and arm64 SSH hosts', () => {
    vi.stubEnv('ORCA_FORK_IDENTITY_IN_TESTS', '1')
    const all = ['darwin-arm64', 'linux-arm64-glibc', 'linux-x64-glibc', 'win32-x64']
    const linux = ['linux-arm64-glibc', 'linux-x64-glibc']
    expect(packaging.packagedServerTemplateTargets(all, linux)).toEqual(linux)
    expect(packaging.packagedServerTemplateTargets(all, ['linux-x64-glibc'])).toEqual(linux)
    expect(packaging.packagedServerTemplateTargets(all, ['darwin-arm64'])).toEqual([
      'darwin-arm64',
      ...linux
    ])
  })

  it('keeps upstream names under upstream unit tests', () => {
    expect(macHelperAppName('Orca Agents')).toBe('Orca Agents')
    expect(macCliCommandName()).toBe('orca')
    expect(linuxDebPackageName()).toBe('orca-ide')
  })
})
