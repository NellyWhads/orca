import { SetClaudeWorkspaceDefaultParams } from '../../../../../shared/rpc-contract/accounts/accounts-params'
import {
  listClaudeWorkspaceDefaults,
  withClaudeWorkspaceAccountDefault
} from '../../../../../shared/agent-accounts/claude/claude-workspace-account-defaults'
import { matchSavedClaudeAccount } from '../../../../claude-accounts/selection/claude-account-selector'
import { defineMethod, InvalidArgumentError } from '../../core'

// Its own method, so a host older than project defaults answers method_not_found, not a no-op.
export const ACCOUNT_WORKSPACE_DEFAULT_METHODS = [
  defineMethod({
    name: 'accounts.listClaudeWorkspaceDefaults',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async (_params, { runtime }) => {
      const store = runtime.requireStore()
      return {
        defaults: listClaudeWorkspaceDefaults(store.getSettings()).map((entry) => ({
          ...entry,
          repoName: store.getRepo(entry.repoId)?.displayName
        }))
      }
    }
  }),
  defineMethod({
    name: 'accounts.setClaudeWorkspaceDefault',
    permission: 'accounts-admin',
    share: 'not-shared',
    params: SetClaudeWorkspaceDefaultParams,
    handler: async (params, { runtime }) => {
      const repo = await runtime.showRepo(params.repo)
      const store = runtime.requireStore()
      const settings = store.getSettings()
      let accountId: string | null = null
      if (params.account !== null) {
        const match = matchSavedClaudeAccount(settings, params.account)
        if (match.kind !== 'match') {
          throw new InvalidArgumentError(
            match.kind === 'ambiguous'
              ? `Several Claude accounts match "${params.account}"; pass one of their ids: ${match.ids.join(', ')}.`
              : `No saved Claude account matches "${params.account}". Run \`orca account list --agent claude\` to see the saved accounts.`
          )
        }
        accountId = match.id
      }
      await store.updateSettings?.(withClaudeWorkspaceAccountDefault(settings, repo.id, accountId))
      return { repoId: repo.id, repoName: repo.displayName, accountId }
    }
  })
] as const
