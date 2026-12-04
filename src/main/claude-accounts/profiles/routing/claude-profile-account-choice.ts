import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  agentAccountLaunchSource,
  type AgentAccountChoice
} from '../../../../shared/agent-accounts/agent-account-choice'
import type { ClaudeManagedAccount } from '../../../../shared/agent-accounts/managed-account-types'
import type { ClaudeProfileDescriptor } from '../claude-profile-paths'
import { findClaudeAccount } from '../../selection/runtime-selection'
import { isSameClaudeLogin, type ClaudeFolderLogin } from '../../sign-in/claude-account-folder'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { claudeAccountRemoved } from './claude-profile-launch-errors'
import { isForkIdentityActive } from '../../../../shared/fork-identity/nellywhads-orca-identity'

/** Never a path, so the shell function refuses to launch rather than run another account. */
const REMOVED_ACCOUNT_POINTER = 'account-removed'
/** Not yet routed: refuses until the pin names its account, never the System default. */
const PENDING_ACCOUNT_POINTER = 'account-pending'
/** This fork never runs Claude on the Mac's own sign-in, so a pin onto it refuses. */
const SYSTEM_SIGN_IN_POINTER = 'account-system-sign-in'

type LaunchRouter = {
  routedProfile(): ClaudeProfileDescriptor | null
  savedAccount(accountId: string): ClaudeManagedAccount | undefined
  coveredBySystemDefault(accountId: string): boolean
  describe(accountId: string): ClaudeProfileDescriptor
}

/** A session's own account when it chose one, else the selection. A chosen account that is gone
 *  refuses: running the selection instead would bill and govern the session as another account.
 *  Null means the launch runs on the System default login. */
export function claudeLaunchProfile(
  router: LaunchRouter,
  choice: AgentAccountChoice | undefined
): ClaudeProfileDescriptor | null {
  if (!choice) {
    return router.routedProfile()
  }
  const saved = router.savedAccount(choice.accountId)
  if (!saved || saved.managedAuthRuntime === 'wsl') {
    throw claudeAccountRemoved()
  }
  return router.coveredBySystemDefault(choice.accountId) ? null : router.describe(choice.accountId)
}

/** The which-account file a pinned terminal re-reads; it only ever names that one account. Kept
 *  outside `claude-profiles/` so removing the account's folder cannot empty it into System default. */
export function pinnedClaudePointerPath(selectedPointer: string, accountId: string): string {
  return join(dirname(dirname(selectedPointer)), 'claude-profile-pins', accountId)
}

export function claudeLaunchPointer(selectedPointer: string, choice?: AgentAccountChoice): string {
  return choice ? pinnedClaudePointerPath(selectedPointer, choice.accountId) : selectedPointer
}

/** Logs every launch's account, and points a pinned terminal at it before it can run `claude`. */
export async function noteClaudeLaunchAccount(
  selectedPointer: string,
  choice: AgentAccountChoice | undefined,
  profile: ClaudeProfileDescriptor | null
): Promise<void> {
  const source = agentAccountLaunchSource(choice)
  console.info(`[claude-profile] launch account=${profile?.accountId ?? 'system'} source=${source}`)
  if (choice) {
    await writePointerFile(
      claudeLaunchPointer(selectedPointer, choice),
      pinnedPointerContent(profile)
    )
  }
}

/** An empty pin means System default to the shell function; under the fork that refuses instead. */
function pinnedPointerContent(profile: ClaudeProfileDescriptor | null): string {
  return profile?.home ?? (isForkIdentityActive() ? SYSTEM_SIGN_IN_POINTER : '')
}

/** A pinned pane's pointer exists before its shell can read it: refusing until routing names its
 *  account, then that account, or refusing when it was removed. A missing file reads as System default. */
export async function pinClaudeLaunchPointer(
  router: LaunchRouter & { pointerPath: string },
  choice: AgentAccountChoice,
  routed: Promise<unknown>
): Promise<void> {
  const path = claudeLaunchPointer(router.pointerPath, choice)
  if ((await readFile(path, 'utf8').catch(() => null)) === null) {
    await writePointerFile(path, PENDING_ACCOUNT_POINTER)
  }
  void routed
    .then(() => {
      let content: string
      try {
        content = pinnedPointerContent(claudeLaunchProfile(router, choice))
      } catch {
        content = REMOVED_ACCOUNT_POINTER
      }
      return writePointerFile(path, content)
    })
    .catch((error: unknown) => console.warn('[claude-profile] Pinned pointer write failed:', error))
}

/** Panes pinned to a removed account then refuse to launch Claude; a missing pin stays missing. */
export async function refusePinnedClaudePointer(
  selectedPointer: string,
  accountId: string
): Promise<void> {
  const path = pinnedClaudePointerPath(selectedPointer, accountId)
  if ((await readFile(path, 'utf8').catch(() => null)) !== null) {
    await writePointerFile(path, REMOVED_ACCOUNT_POINTER)
  }
}

async function writePointerFile(path: string, home: string): Promise<void> {
  if ((await readFile(path, 'utf8').catch(() => null)) === home) {
    return
  }
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  // Rename so a shell reading it mid-write never sees a partial path.
  const staged = `${path}.${randomUUID()}.tmp`
  await writeFile(staged, home, { mode: 0o600 })
  await rename(staged, path)
}

/** Compare pre-routing terminals against the selection; null means no account is selected. */
export function claudeSystemDefaultRunsAnotherAccount(
  router: {
    selectedProfile(): ClaudeProfileDescriptor | null
    accountLogin(accountId: string): ClaudeFolderLogin | null
    systemDefaultLogin(maxAgeMs?: number): ClaudeFolderLogin | null
  },
  settings: Pick<GlobalSettings, 'claudeManagedAccounts'>
): boolean | null {
  const profile = router.selectedProfile()
  if (!profile) {
    return null
  }
  const selected =
    router.accountLogin(profile.accountId) ?? findClaudeAccount(settings, profile.accountId)
  const systemDefault = router.systemDefaultLogin(5_000)
  return !selected || !systemDefault || !isSameClaudeLogin(selected, systemDefault)
}
