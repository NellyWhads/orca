import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useAppStore } from '@/store/index'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import { isWslUncPath } from '../../../../../../shared/file-access/wsl-paths'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import { useStructuredAgentSessionHostCapabilityState } from '@/runtime/native-chat/host-capabilities/structured-agent-session-host-capability'
import { AGENT_SESSION_SET_ACCOUNT_RUNTIME_CAPABILITY } from '../../../../../../shared/agent-session/lifecycle/operations/agent-session-create-capabilities'
import {
  getManagedAccountDisplayName,
  getManagedAccountInlineLabel
} from '../../../../../../shared/agent-accounts/managed-account-display-names'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

export type NativeChatSessionAccount = {
  /** The account this chat alone runs on; null while it follows the selection. */
  pinnedId: string | null
  accounts: { id: string; label: string }[]
  /** A turn is running: it finishes on its account, and a change applies from the next message. */
  working: boolean
  choose: (accountId: string | null) => Promise<unknown>
}

/** A Claude chat's own account on this computer, read from the status feed; null where the host
 *  can't pin one (another computer's chat, an older host, no saved accounts). */
export function useNativeChatSessionAccount(
  target: RuntimeClientTarget,
  sessionId: string | null | undefined,
  agent: string | null | undefined
): NativeChatSessionAccount | null {
  const supported =
    useStructuredAgentSessionHostCapabilityState(
      target,
      AGENT_SESSION_SET_ACCOUNT_RUNTIME_CAPABILITY
    ) === 'supported'
  const saved = useAppStoreKey('settings', (settings) => settings?.claudeManagedAccounts)
  const names = useAppStoreKey('settings', (settings) => settings?.managedAccountDisplayNames)
  const feed = useMemo(() => getStructuredAgentSessionStatusFeed(target), [target])
  useEffect(() => (supported ? feed.activate() : undefined), [supported, feed])
  const subscribe = useCallback(
    (listener: () => void) => (sessionId ? feed.subscribeSession(sessionId, listener) : () => {}),
    [feed, sessionId]
  )
  const summary = useSyncExternalStore(subscribe, () =>
    sessionId ? feed.getSnapshot().get(sessionId) : undefined
  )
  const pinnedId = summary?.accountChoice?.accountId ?? null
  // A WSL chat runs its guest's sign-in, so its host refuses a pin there.
  const inWsl = useAppStore((state) => {
    const path = summary ? findWorktreeById(state, summary.workspaceId)?.path : undefined
    return path ? isWslUncPath(path) : false
  })
  const choose = useCallback(
    (accountId: string | null) =>
      callStructuredAgentSession(target, 'agentSession.setAccount', { sessionId, accountId }),
    [target, sessionId]
  )
  const accounts = useMemo(
    () =>
      (saved ?? [])
        .filter((account) => account.managedAuthRuntime !== 'wsl')
        .map((account) => ({
          id: account.id,
          label: getManagedAccountInlineLabel({
            email: account.email,
            displayName: getManagedAccountDisplayName(names, 'claude', account.id)
          })
        })),
    [saved, names]
  )
  return supported &&
    agent === 'claude' &&
    target.kind === 'local' &&
    !inWsl &&
    sessionId &&
    accounts.length
    ? { pinnedId, accounts, working: summary?.status === 'working', choose }
    : null
}
