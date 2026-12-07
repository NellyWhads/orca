import type { AgentAccountChoice } from '../../../../../../shared/agent-accounts/agent-account-choice'
import { foundOnAccount } from './structured-agent-session-create-account'
import { assertAgentPromptRequestActive } from '../../../../terminal/input/agent-prompt-signals'
import type {
  AgentSessionAttachResult,
  AgentSessionMutationEnvelope,
  AgentSessionMutationResult
} from '../../../../../../shared/agent-session/agent-session-wire'
import type { StructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import type { StructuredAgentSessionCaller } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-host-types'
import type { StructuredAgentSessionFirstMessage } from '../../../../../../shared/agent-session/lifecycle/operations/structured-agent-session-create'
import type { OrcaRuntimeService } from '../../../../orca-runtime'
import type { StructuredAgentId } from '../../../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import type { NewChatTabPerson } from '../../../../../bots/team-share/teammate-rules'
import type { ChatAuthor } from './structured-agent-session-create-tab-person'
import { resolveUncommittedStructuredCreate } from './structured-agent-session-precommit-refusal'
import { structuredAgentSessionCreateIntentFingerprint } from './structured-agent-session-create-intent'
import {
  commitStructuredAgentSessionCreate,
  prepareStructuredAgentSessionCreateForWorktree
} from './structured-agent-session-create'

/** A chat this host starts itself: a launch, a worker, a bot or an automation. */
export async function createStructuredAgentSessionForWorktree(args: {
  runtime: OrcaRuntimeService
  ensureHost: () => Promise<StructuredAgentSessionHost>
  caller: StructuredAgentSessionCaller
  envelope: AgentSessionMutationEnvelope
  worktree: string
  agent: StructuredAgentId
  activate: boolean
  optionsMode?: 'replace-model-selection'
  options?: Readonly<Record<string, string>>
  tabId?: string
  /** Create without starting the agent; its first message starts it. */
  atRest?: true
  /** Whom the chat's tab is for, decided by the creator (`commitStructuredAgentSessionCreate`). */
  person: NewChatTabPerson
  stampsActsFor?: true
  author?: ChatAuthor
  firstMessage?: StructuredAgentSessionFirstMessage
  signal?: AbortSignal
  userConversationName?: string
  beforeFirstMessage?: () => void | Promise<void>
  beforeDelivery?: () => boolean
  accountChoice?: AgentAccountChoice
}): Promise<AgentSessionMutationResult<AgentSessionAttachResult>> {
  // An at-rest create's ledger row is keyed by its intent, as a client's create is.
  const envelope = args.atRest
    ? { ...args.envelope, payloadFingerprint: structuredAgentSessionCreateIntentFingerprint(args) }
    : args.envelope
  const { signal, beforeDelivery } = args
  // An aborted launch also withdraws the opening message once founding is under way.
  const deliverable = signal
    ? () => !signal.aborted && (beforeDelivery?.() ?? true)
    : beforeDelivery
  const prepared = await resolveUncommittedStructuredCreate(
    async () =>
      foundOnAccount(
        args.runtime,
        await prepareStructuredAgentSessionCreateForWorktree({
          ...args,
          envelope,
          ...(deliverable ? { beforeDelivery: deliverable } : {})
        }),
        args.accountChoice
      ),
    args.agent
  )
  if ('refusal' in prepared) {
    return { ok: false, refusal: prepared.refusal }
  }
  assertAgentPromptRequestActive(args.signal)
  // Commit reads only its own fields from the rest.
  return commitStructuredAgentSessionCreate({ ...args, prepared, person: args.person })
}
