import { z } from 'zod'
import type { TuiAgent } from '../../../../../../../../shared/agent-launch/catalog/tui-agent'
import {
  claudeAccountRequestEnv,
  type AgentAccountChoice,
  type AgentAccountChoiceSource
} from '../../../../../../../../shared/agent-accounts/agent-account-choice'
import { matchSavedClaudeAccount } from '../../../../../../../claude-accounts/selection/claude-account-selector'
import type { ManagedAccountNameSettings } from '../../../../../../../../shared/agent-accounts/managed-account-display-names'
import type { GlobalSettings } from '../../../../../../../../shared/settings/global-settings-types'
import { getSelectedClaudeAccountIdForTarget } from '../../../../../../../claude-accounts/selection/runtime-selection'
import {
  requireClaudeWorkspaceDefaultChoice,
  type ClaudeWorkspaceAccountDefaultSettings
} from '../../../../../../../../shared/agent-accounts/claude/claude-workspace-account-defaults'
import { OrchestrationError } from '../../../../../../orchestration/orchestration-error'
import type { AgentSessionRecordStore } from '../../../../../../agent-session/records/agent-session-record-store'
import { setAgentSessionAccountChoice } from '../../../../../../agent-session/records/agent-session-account-choice'
import type { OrchestrationDb } from '../../../../../../orchestration/db/orchestration-db'
import { parseRecordedWorkerLaunchOptions } from './worker-launch-preferences'

export type { AgentAccountChoice }

type ClaudeAccountSettings = Pick<
  GlobalSettings,
  | 'claudeManagedAccounts'
  | 'activeClaudeManagedAccountId'
  | 'activeClaudeManagedAccountIdsByRuntime'
>

export type WorkerAccountSettings = Partial<ClaudeAccountSettings> &
  ManagedAccountNameSettings &
  ClaudeWorkspaceAccountDefaultSettings

/**
 * The Claude account a worker runs on, in order: `--account`, its project's default account (which
 * refuses once removed), then the account selected now. The worker keeps it, so a follow-up sent
 * after a switch still runs where the work began.
 */
export function resolveWorkerAccountChoice(
  readSettings: () => WorkerAccountSettings,
  args: {
    account?: string
    agent: TuiAgent | undefined
    terminal?: string
    followUp: boolean
    /** The worktree runs on another computer, whose own Claude sign-in the worker uses. */
    remote?: boolean
    /** `account` came from the retried work rather than the caller: it keeps how it was chosen. */
    inheritedAccountSource?: AgentAccountChoiceSource
    /** The worker's workspace, whose project may name a default account. */
    workspaceId?: string
    projectName?: string
  }
): AgentAccountChoice | undefined {
  const { account, agent } = args
  // Work that already ran on this account keeps it; only a caller's own --account is checked.
  const named = !args.followUp && !args.inheritedAccountSource
  if (args.remote) {
    if (account && named) {
      throw refusal(
        "--account can't be applied to a worktree on another computer: its worker runs on that computer's own Claude sign-in."
      )
    }
    // Never record an account the worker did not run on.
    return undefined
  }
  const stored = readStoredSettings(readSettings, account)
  if (!stored) {
    return undefined
  }
  const settings = {
    ...stored,
    claudeManagedAccounts: stored.claudeManagedAccounts ?? [],
    activeClaudeManagedAccountId: stored.activeClaudeManagedAccountId ?? null
  }
  if (account && args.terminal && named) {
    throw refusal('--account cannot be applied when reusing an existing terminal.')
  }
  if (agent !== 'claude') {
    if (account && named) {
      throw refusal(
        `--account chooses a Claude account; ${agent ?? 'this'} workers run on their own selected account.`
      )
    }
    return undefined
  }
  if (account) {
    const accountId = resolveSavedClaudeAccountId(settings, account, !named)
    // A follow-up keeps the account its work began on, which a WSL lane already ran.
    return {
      accountId,
      source: args.inheritedAccountSource ?? (args.followUp ? 'selection' : 'explicit')
    }
  }
  const workspaceDefault = requireClaudeWorkspaceDefaultChoice(
    settings,
    args.workspaceId,
    () => args.projectName,
    refusal
  )
  if (workspaceDefault) {
    return workspaceDefault
  }
  const selected = getSelectedClaudeAccountIdForTarget(settings, { runtime: 'host' })
  return selected ? { accountId: selected, source: 'selection' } : undefined
}

function resolveSavedClaudeAccountId(
  settings: ClaudeAccountSettings & ManagedAccountNameSettings,
  query: string,
  followUp: boolean
): string {
  const match = matchSavedClaudeAccount(settings, query)
  if (match.kind === 'match') {
    return match.id
  }
  if (followUp) {
    // Never move a worker's work onto another account behind its coordinator's back.
    throw refusal(
      `The Claude account this worker ran on (${query}) was removed, so its follow-up cannot run there. Start a new worker with worker-start --account.`
    )
  }
  throw refusal(
    match.kind === 'ambiguous'
      ? `Several Claude accounts match "${query}"; pass one of their ids: ${match.ids.join(', ')}.`
      : `No saved Claude account matches "${query}". Run \`orca account list --agent claude\` to see the saved accounts.`
  )
}

/** A host without settings has no selection to keep; only a named account must be found. */
function readStoredSettings(
  readSettings: () => WorkerAccountSettings,
  account: string | undefined
): WorkerAccountSettings | null {
  try {
    return readSettings()
  } catch (error) {
    if (account) {
      throw error
    }
    return null
  }
}

function refusal(message: string): OrchestrationError {
  return new OrchestrationError('invalid_argument', `${message} No effects were applied.`, {
    effectsApplied: false
  })
}

const RecordedWorkerAccount = z.looseObject({
  account: z.looseObject({ accountId: z.string(), source: z.string().optional() }).nullish()
})

/** The Claude account a Dispatch's worker ran on and how it was chosen, as its start options recorded it. */
export function recordedWorkerAccountChoice(
  raw: string
): { accountId: string; source?: AgentAccountChoiceSource } | undefined {
  let decoded: unknown
  try {
    decoded = JSON.parse(raw)
  } catch {
    return undefined
  }
  const parsed = RecordedWorkerAccount.safeParse(decoded)
  const accountId = parsed.success ? parsed.data.account?.accountId.trim() : undefined
  if (!parsed.success || !accountId) {
    return undefined
  }
  const source = parsed.data.account?.source
  return source === 'explicit' || source === 'workspace' || source === 'selection'
    ? { accountId, source }
    : { accountId }
}

export function recordedWorkerAccount(raw: string): string | undefined {
  return recordedWorkerAccountChoice(raw)?.accountId
}

/** A retry runs where the failed work ran, chosen as it was there, unless the caller names another
 *  account or agent, or runs it on another server. */
export function withRetryWorkerAccount<
  T extends {
    retryOf?: string
    terminal?: string
    on?: string
    agent?: string
    account?: string
    inheritedAccountSource?: AgentAccountChoiceSource
  }
>(db: OrchestrationDb, params: T): T {
  const prior = params.retryOf && db.getWorkerDispatch(params.retryOf)
  if (!prior || params.terminal || params.on || params.account !== undefined) {
    return params
  }
  const recorded = recordedWorkerAccountChoice(prior.start_options)
  const sameAgent = params.agent === parseRecordedWorkerLaunchOptions(prior.start_options).agent
  return recorded && sameAgent
    ? {
        ...params,
        account: recorded.accountId,
        inheritedAccountSource: recorded.source ?? 'selection'
      }
    : params
}

/** `--item` and `--account` both name things on this computer, so neither can go with `--on`. */
export function refuseLocalOnlyWorkerStartFlagsWithOn(params: {
  on?: string
  origin?: string
  account?: string
}): void {
  if (!params.on) {
    return
  }
  if (params.origin !== undefined) {
    throw new OrchestrationError(
      'invalid_argument',
      "--item can't be combined with --on: worker-start --item starts workers on this computer, where the item is. No effects were applied.",
      { effectsApplied: false }
    )
  }
  if (params.account !== undefined) {
    throw new OrchestrationError(
      'invalid_argument',
      "--account can't be combined with --on: account ids belong to the computer that runs the worker. No effects were applied.",
      { effectsApplied: false }
    )
  }
}

/** The startup env that runs a new worktree's agent terminal on the worker's account. */
export function workerAccountStartupEnv(choice: AgentAccountChoice | undefined): {
  startupAccountEnv?: Record<string, string>
} {
  return choice ? { startupAccountEnv: claudeAccountRequestEnv(choice) } : {}
}

/** Pins a new worker chat to its account before its preamble turn, so no turn runs elsewhere. */
export async function pinWorkerSessionAccount(
  created: {
    identity: { sessionId: string }
    host: { deps: { store: Pick<AgentSessionRecordStore, 'updateRecord'> } }
  },
  accountChoice: AgentAccountChoice | undefined
): Promise<void> {
  if (accountChoice) {
    await setAgentSessionAccountChoice(
      created.host.deps.store,
      created.identity.sessionId,
      accountChoice
    )
  }
}
