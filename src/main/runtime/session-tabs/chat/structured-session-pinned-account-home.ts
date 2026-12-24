import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import {
  agentSessionAccountHome,
  type AgentSessionAccountHome
} from '../../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import { getClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { CLAUDE_STRUCTURED_AGENT } from '../../../claude/structured/claude-structured-agent-definition'
import { OrcaRuntimeWithStructuredSessionAccountHome as AccountHomeRuntime } from './structured-session-account-home'

type Prepare = AccountHomeRuntime['prepareStructuredAgentLaunchAccountHome']

/** A pinned Claude chat reads and starts on its own account; everything else stays upstream's. */
export abstract class OrcaRuntimeWithPinnedAccountHome extends AccountHomeRuntime {
  override async resolveStructuredAgentLaunchAccountHome(
    record: AgentSessionRecord,
    purpose: 'read' | 'identity' = 'read'
  ): Promise<AgentSessionAccountHome | null> {
    const pinned = await pinnedClaudeLaunchAccountHome(record, purpose)
    return pinned !== undefined
      ? pinned
      : super.resolveStructuredAgentLaunchAccountHome(record, purpose)
  }

  /** A named target account decides over the pin. */
  override async prepareStructuredAgentLaunchAccountHome(
    ...args: Parameters<Prepare>
  ): Promise<Awaited<ReturnType<Prepare>>> {
    const [record, , , targetAccount] = args
    const pinned = targetAccount ? undefined : await pinnedClaudeLaunchAccountHome(record, 'launch')
    return pinned !== undefined ? pinned : super.prepareStructuredAgentLaunchAccountHome(...args)
  }
}

/**
 * The home a pinned Claude chat launches under, whatever is selected: its kept agent, usage-limit
 * hold and model catalog then all read the pinned account. Undefined for a chat that follows the
 * selection; null when the pinned account is gone, so nothing replaces the agent and its next
 * launch refuses instead.
 */
export async function pinnedClaudeLaunchAccountHome(
  record: AgentSessionRecord,
  purpose: 'read' | 'identity' | 'launch'
): Promise<AgentSessionAccountHome | null | undefined> {
  const router = getClaudeProfileRouter()
  const choice = record.accountChoice
  if (!choice || !router || record.provider !== 'claude' || record.location.wslDistro !== null) {
    return undefined
  }
  try {
    const home = router.routedHome(purpose === 'read' ? 'checked' : 'identity', choice)
    if (home && purpose === 'launch') {
      await router.prepareAccount(choice.accountId)
    }
    return agentSessionAccountHome(CLAUDE_STRUCTURED_AGENT, home ?? router.systemDefaultHome())
  } catch {
    return null
  }
}
