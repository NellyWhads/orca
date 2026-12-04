import type { HandlerContext } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { getOptionalStringFlag } from '../arguments/flags'

type WorkspaceDefaultResult = { repoId: string; repoName?: string; accountId: string | null }

/** `orca account default`: the Claude account a project's new sessions run on when they name none. */
export async function setClaudeWorkspaceDefault({ flags, client, json }: HandlerContext) {
  const agent = getOptionalStringFlag(flags, 'agent') ?? 'claude'
  if (agent !== 'claude') {
    throw new RuntimeClientError(
      'invalid_argument',
      'Project default accounts are Claude-only for now. Use --agent claude.'
    )
  }
  const repo = getOptionalStringFlag(flags, 'repo')
  const account = getOptionalStringFlag(flags, 'account')
  const clear = flags.get('clear') === true
  if (!repo || (account === undefined) === !clear) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Pass --repo <selector> and either --account <id|email|label> or --clear.'
    )
  }
  const response = await client.call<WorkspaceDefaultResult>('accounts.setClaudeWorkspaceDefault', {
    repo,
    account: clear ? null : account
  })
  printResult(response, json, (result) => {
    const name = result.repoName ?? result.repoId
    return result.accountId
      ? `New Claude sessions in ${name} run on account ${result.accountId} unless they name another.`
      : `New Claude sessions in ${name} follow the selected account again.`
  })
}
