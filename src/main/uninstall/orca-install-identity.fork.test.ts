import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { isOrcaAttributedPrompt } from '../macos-permissions/macos-tcc-prompt-watch'
import { getMacosNotificationBundleId } from '../notifications/macos-notification-bundle-id'
import { isOrcaPreferencesDomain } from '../window/desktop-integration/macos-press-and-hold-default'
import { resolveOrcaInstallIdentity } from './orca-install-identity'

beforeEach(() => vi.stubEnv('ORCA_FORK_IDENTITY_IN_TESTS', '1'))
afterEach(() => vi.unstubAllEnvs())

it('never offers a command that uninstalls the official Orca beside F-Orca', async () => {
  const host = {
    isPackaged: true,
    homeDir: '/home/me',
    env: {},
    exists: async () => true,
    readText: async () => null,
    listDir: async () => []
  }
  await expect(
    resolveOrcaInstallIdentity({
      ...host,
      platform: 'darwin',
      exePath: '/Applications/F-Orca.app/Contents/MacOS/F-Orca',
      linuxPackageType: null
    })
  ).resolves.toMatchObject({ installKind: 'mac-app', removeAppCommand: null })
  await expect(
    resolveOrcaInstallIdentity({
      ...host,
      platform: 'linux',
      exePath: '/opt/F-Orca/f-orca',
      linuxPackageType: 'deb'
    })
  ).resolves.toMatchObject({ removeAppCommand: 'sudo apt remove f-orca' })
})

it("uses F-Orca's own bundle id for macOS settings and prompts, not the official Orca's", () => {
  vi.stubEnv('ORCA_DEV_MACOS_BUNDLE_ID', undefined)
  const prompt = (responsibleIdentifier: string) =>
    isOrcaAttributedPrompt({
      service: 'kTCCServiceSystemPolicyAllFiles',
      accessingIdentifier: 'zsh',
      responsibleIdentifier
    })
  expect(getMacosNotificationBundleId()).toBe('local.nellywhads.orca')
  expect(isOrcaPreferencesDomain('local.nellywhads.orca')).toBe(true)
  expect(isOrcaPreferencesDomain('com.stablyai.orca')).toBe(false)
  expect(prompt('local.nellywhads.orca')).toBe(true)
  expect(prompt('local.nellywhads.orca.helper')).toBe(true)
  expect(prompt('com.stablyai.orca')).toBe(false)
})
