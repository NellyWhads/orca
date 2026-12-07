import type { HandlerContext } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { formatAccountsBlock } from './account-list-format'
import { getOptionalStringFlag } from '../arguments/flags'

type ListedDefault = {
  repoId: string
  repoName?: string
  accountId: string
  accountName: string
  removed: boolean
}

type WorkspaceDefaultResult = { repoId: string; repoName?: string; accountId: string | null }

/** Adds the project defaults to an account listing; none from a host older than them. */
export async function withClaudeProjectDefaults<Listing extends object>(
  { client }: Pick<HandlerContext, 'client'>,
  listing: Listing
): Promise<Listing & { claudeProjectDefaults?: ListedDefault[] }> {
  try {
    const response = await client.call<{ defaults: ListedDefault[] }>(
      'accounts.listClaudeWorkspaceDefaults'
    )
    const { defaults } = response.result
    return defaults.length > 0 ? { ...listing, claudeProjectDefaults: defaults } : listing
  } catch (error) {
    if (error instanceof RuntimeClientError && error.code === 'method_not_found') {
      return listing
    }
    throw error
  }
}

/** The Claude accounts, then the project defaults they were listed with. */
export function formatClaudeListing(
  accounts: Parameters<typeof formatAccountsBlock>[1],
  defaults?: readonly ListedDefault[]
): string {
  const block = formatAccountsBlock('Claude', accounts)
  return defaults
    ? `${block}

${formatClaudeProjectDefaults(defaults)}`
    : block
}

function formatClaudeProjectDefaults(defaults: readonly ListedDefault[]): string {
  if (defaults.length === 0) {
    return 'No project has a default Claude account.'
  }
  const lines = defaults.map(({ repoId, repoName, accountId, accountName, removed }) =>
    [
      `  ${repoName ?? repoId}`,
      accountName,
      ...(accountName === accountId ? [] : [accountId]),
      ...(removed ? ["(removed: new Claude sessions here won't start)"] : [])
    ].join('  ')
  )
  return `Project default Claude accounts (${defaults.length}):\n${lines.join('\n')}`
}

/** Says what an older host lacks; its bare "Unknown method" names nothing to do. */
async function onHostWithProjectDefaults<T>(call: Promise<T>): Promise<T> {
  return call.catch((error: unknown) => {
    throw error instanceof RuntimeClientError && error.code === 'method_not_found'
      ? new RuntimeClientError(
          'incompatible_runtime',
          'This Orca host does not support project default accounts. Nothing was changed; update or restart Orca and try again.'
        )
      : error
  })
}

/** `orca account default`: shows or sets the Claude account a project's new sessions run on when
 *  they name none. */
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
  if (account === undefined && !clear) {
    const listed = await onHostWithProjectDefaults(
      client.call<{ defaults: ListedDefault[] }>('accounts.listClaudeWorkspaceDefaults')
    )
    const repoId = repo
      ? (await client.call<{ repo: { id: string } }>('repo.show', { repo })).result.repo.id
      : undefined
    const defaults = listed.result.defaults.filter((entry) => !repoId || entry.repoId === repoId)
    printResult({ ...listed, result: { defaults } }, json, (result) =>
      repoId && result.defaults.length === 0
        ? `No default Claude account for ${repo}; its new sessions follow the selected account.`
        : formatClaudeProjectDefaults(result.defaults)
    )
    return
  }
  if (!repo || (account === undefined) === !clear) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Pass --repo <selector> and either --account <id|email|label> or --clear.'
    )
  }
  const response = await onHostWithProjectDefaults(
    client.call<WorkspaceDefaultResult>('accounts.setClaudeWorkspaceDefault', {
      repo,
      account: clear ? null : account
    })
  )
  printResult(response, json, (result) => {
    const name = result.repoName ?? result.repoId
    return result.accountId
      ? `New Claude sessions in ${name} run on account ${result.accountId} unless they name another.`
      : `New Claude sessions in ${name} follow the selected account again.`
  })
}
