// FORK-ONLY: a pinned chat is never moved by an automatic account switch; it says why it waits.

import type { StructuredAgentSessionMutationContext } from '../operations/structured-agent-session-mutation-context'
import type { createAutomaticSwitchNoteWriter } from '../structured-agent-session-orca-note'
import type { HostUsageLimitCut } from './structured-agent-session-usage-limit-chain'
import { isUsageLimitChatOpen } from './structured-agent-session-usage-limit-disposition'
import { translateAutomaticSwitchText } from '../../../providers/accounts/automatic-switch-reason'
import type { AutomaticSwitchProvider } from '../../../providers/accounts/automatic-switch-adapter'
import { getClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'

export function pinnedChatAtLimitText(account: string): string {
  return translateAutomaticSwitchText(
    'accounts.automaticSwitchReason.pinned',
    "Not switched: this chat is pinned to {{account}}. It continues when that account's usage resets, or choose another account from the chat header.",
    { account }
  )
}

/** Notes a fresh limit on a pinned chat where an unpinned one would have been switched. */
export function notePinnedChatAtLimit(
  deps: StructuredAgentSessionMutationContext['deps'],
  notes: Pick<ReturnType<typeof createAutomaticSwitchNoteWriter>, 'write'>,
  id: string,
  cut: HostUsageLimitCut,
  active: boolean,
  afterByProvider: ReadonlyMap<AutomaticSwitchProvider, number>
): void {
  const record = deps.store.getRecord(id)
  const accountId = record?.accountChoice?.accountId
  const floor = record ? afterByProvider.get(record.provider) : undefined
  if (
    !active ||
    !record ||
    !accountId ||
    cut.chain !== 0 ||
    cut.turnEndedAt === undefined ||
    floor === undefined ||
    !Number.isFinite(floor) ||
    cut.turnEndedAt <= floor ||
    record.location.executionHostId !== deps.store.hostId ||
    record.location.wslDistro !== null ||
    !isUsageLimitChatOpen(deps.store, id)
  ) {
    return
  }
  const label =
    deps.usageLimitAutoContinue?.accountLabel?.(record.provider, accountId)?.label ||
    (record.provider === 'claude' ? getClaudeProfileRouter()?.savedAccount(accountId)?.email : '')
  void notes.write(id, cut, pinnedChatAtLimitText(label || accountId))
}
