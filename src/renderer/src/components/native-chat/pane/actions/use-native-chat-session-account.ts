import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useAppStore } from '@/store/index'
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
  const saved = useAppStore((state) => state.settings?.claudeManagedAccounts)
  const names = useAppStore((state) => state.settings?.managedAccountDisplayNames)
  const feed = useMemo(() => getStructuredAgentSessionStatusFeed(target), [target])
  useEffect(() => (supported ? feed.activate() : undefined), [supported, feed])
  const subscribe = useCallback(
    (listener: () => void) => (sessionId ? feed.subscribeSession(sessionId, listener) : () => {}),
    [feed, sessionId]
  )
  const pinnedId = useSyncExternalStore(subscribe, () =>
    sessionId ? (feed.getSnapshot().get(sessionId)?.accountChoice?.accountId ?? null) : null
  )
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
  return supported && agent === 'claude' && target.kind === 'local' && sessionId && accounts.length
    ? { pinnedId, accounts, choose }
    : null
}
