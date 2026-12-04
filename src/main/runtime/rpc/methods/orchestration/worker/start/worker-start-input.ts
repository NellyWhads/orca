import type { z } from 'zod'
import type { AgentAccountChoiceSource } from '../../../../../../../shared/agent-accounts/agent-account-choice'
import type { WorkerStartParams } from '../../../../../../../shared/rpc-contract/orchestration/orchestration-worker-start-params'

export type WorkerStartInput = z.infer<typeof WorkerStartParams> & {
  /** Set internally when `model`/`effort` were defaulted from `--retry-of` or a follow-up, never supplied by callers. */
  inheritedLaunchPreferences?: boolean
  /** Set internally when `worktree` was defaulted from `--retry-of`, never supplied by callers. */
  inheritedWorktree?: boolean
  /** Set internally when `account` was carried from `--retry-of`: how the retried work chose it. */
  inheritedAccountSource?: AgentAccountChoiceSource
}
