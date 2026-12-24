import type { ClaudeProfileRouter } from './claude-profile-router'
import type { ClaudeEnvPatch } from '../../runtime-auth/environment'
import type { ClaudeRuntimeAuthPreparation } from '../../runtime-auth/runtime-auth-types'
import { HOST_SYSTEM_DEFAULT_USAGE_IDS } from '../../../../shared/agent-accounts/host-system-default-usage'
import { CLAUDE_ACCOUNT_NEEDS_SIGN_IN_MESSAGE } from '../../../../shared/agent-accounts/claude/claude-sign-in-link'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import { isClaudeFolderLoginForAccount } from '../../selection/observed-claude-managed-login'
import {
  claudeStateFileAsync,
  isSameClaudeLogin,
  readClaudeFolderLoginAsync
} from '../../sign-in/claude-account-folder'
import type { ClaudeProfileDescriptor } from '../claude-profile-paths'
import type { AgentAccountChoice } from '../../../../shared/agent-accounts/agent-account-choice'
import { claudeLaunchPointer } from './claude-profile-account-choice'

/** Non-blocking mismatch check for active rate-limit fetches. */
export async function isClaudeAccountFolderMismatchedAsync(
  router: Pick<ClaudeProfileRouter, 'savedAccount' | 'savedAccounts' | 'accountHome' | 'userHome'>,
  accountId: string
): Promise<boolean> {
  const saved = router.savedAccount(accountId)
  if (!saved) {
    return false
  }
  const stateFile = await claudeStateFileAsync(router.accountHome(accountId), router.userHome)
  const login = await readClaudeFolderLoginAsync(stateFile)
  return Boolean(login && !isClaudeFolderLoginForAccount(router.savedAccounts(), saved, login))
}

/** Usage reads use the same login route as account launches; reads accountLogin at most once. */
export function claudeAccountUsagePreparation(
  router: Pick<
    ClaudeProfileRouter,
    | 'savedAccount'
    | 'savedAccounts'
    | 'accountLogin'
    | 'systemDefaultLogin'
    | 'systemDefaultHome'
    | 'accountHome'
  >,
  accountId: string
): ClaudeRuntimeAuthPreparation {
  const systemResult = (): ClaudeRuntimeAuthPreparation => ({
    configDir: router.systemDefaultHome(),
    envPatch: {},
    provenance: 'system',
    // An email-only login match is not proof this is the saved account's own reading.
    readingAccount: { accountId: null, runtime: 'host', wslDistro: null }
  })
  if (accountId === HOST_SYSTEM_DEFAULT_USAGE_IDS.claude) {
    return systemResult()
  }
  const saved = router.savedAccount(accountId)
  const login = router.accountLogin(accountId)
  if (!login) {
    const systemDefault = saved ? router.systemDefaultLogin() : null
    if (saved && systemDefault && isSameClaudeLogin(saved, systemDefault)) {
      return systemResult()
    }
  }
  const home = router.accountHome(accountId)
  if (saved && login && !isClaudeFolderLoginForAccount(router.savedAccounts(), saved, login)) {
    return {
      configDir: home,
      envPatch: {},
      provenance: 'profile:unavailable',
      usageError: CLAUDE_ACCOUNT_NEEDS_SIGN_IN_MESSAGE
    }
  }
  return {
    configDir: home,
    envPatch: { CLAUDE_CONFIG_DIR: home },
    provenance: `profile:${accountId}`,
    readingAccount: { accountId, runtime: 'host', wslDistro: null }
  }
}

export function claudeHostLaunchEnv(
  pointerPath: string,
  routedHome: string | null
): ClaudeEnvPatch {
  return {
    [CLAUDE_PROFILE_POINTER_ENV]: pointerPath,
    // Preserve the user's inherited CLAUDE_CONFIG_DIR for System default.
    ...(routedHome
      ? { CLAUDE_CONFIG_DIR: routedHome, [CLAUDE_INJECTED_CONFIG_DIR_ENV]: routedHome }
      : {})
  }
}

export function claudeHostLaunchPreparation(
  router: Pick<ClaudeProfileRouter, 'routedHome' | 'systemDefaultHome' | 'launchEnv'>,
  profile: ClaudeProfileDescriptor | null,
  choice?: AgentAccountChoice
): ClaudeRuntimeAuthPreparation {
  const home = router.routedHome('checked', choice)
  return {
    configDir: home ?? router.systemDefaultHome(),
    runtime: 'host',
    wslDistro: null,
    wslLinuxConfigDir: null,
    envPatch: router.launchEnv(choice),
    provenance: home ? `profile:${profile?.accountId}` : 'system',
    readingAccount: {
      accountId: home && profile ? profile.accountId : null,
      runtime: 'host',
      wslDistro: null
    }
  }
}

/** A launch's env: its own account's pointer and home when it chose one, else the selection's. */
export function claudeChoiceLaunchEnv(
  router: {
    pointerPath: string
    routedHome(availability: 'checked', choice?: AgentAccountChoice): string | null
  },
  choice?: AgentAccountChoice
): ClaudeEnvPatch {
  const pointer = claudeLaunchPointer(router.pointerPath, choice)
  return claudeHostLaunchEnv(pointer, router.routedHome('checked', choice))
}
