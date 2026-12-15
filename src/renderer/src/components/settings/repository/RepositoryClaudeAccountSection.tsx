import { useId } from 'react'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import type { Repo } from '../../../../../shared/repository/repo-types'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../../../shared/execution-host/execution-host'
import {
  getManagedAccountDisplayName,
  getManagedAccountInlineLabel
} from '../../../../../shared/agent-accounts/managed-account-display-names'
import { toast } from 'sonner'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { searchKeywordTranslator } from '../search/settings-search-keywords'

// Radix forbids empty item values; this one means "follow the selected account".
const SELECTION_VALUE = '__selected_account__'

/** The Claude account new sessions in this project run on when they name none; this computer only. */
export function RepositoryClaudeAccountSection({
  repo,
  forceVisible = false
}: {
  repo: Repo
  forceVisible?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const selectLabelId = useId()
  const translateSearchKeyword = searchKeywordTranslator(t)
  const accounts = useAppStoreKey('settings', (settings) => settings?.claudeManagedAccounts)
  const names = useAppStoreKey('settings', (settings) => settings?.managedAccountDisplayNames)
  const defaults = useAppStoreKey('settings', (settings) => settings?.claudeAccountDefaultsByRepo)
  const choices = (accounts ?? []).filter((account) => account.managedAuthRuntime !== 'wsl')
  const picked = defaults?.[repo.id]
  // Account ids belong to the computer that runs the session; a paired host keeps its own.
  if (
    getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID ||
    (choices.length === 0 && !picked)
  ) {
    return null
  }
  const title = t('components.RepositoryClaudeAccountSection.title', 'Project default')
  const description = t(
    'components.RepositoryClaudeAccountSection.description',
    "New Claude chats, terminals and workers in this project start on this saved account unless they name their own, and stay pinned to it. Changing the project default later doesn't move them."
  )
  // A default naming a removed account refuses new sessions; never show it as "Selected account".
  const removed = Boolean(picked) && !choices.some((account) => account.id === picked)
  const value = picked ?? SELECTION_VALUE
  return (
    <SearchableSetting
      title={title}
      description={description}
      keywords={[
        repo.displayName,
        ...translateSearchKeyword(
          'components.RepositoryClaudeAccountSection.keywordClaude',
          'claude'
        ),
        ...translateSearchKeyword(
          'components.RepositoryClaudeAccountSection.keywordAccount',
          'account'
        )
      ]}
      className="space-y-3 py-3"
      forceVisible={forceVisible}
    >
      <div className="min-w-0 space-y-1">
        <div className="text-sm font-semibold">{title}</div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="space-y-1.5">
        <span id={selectLabelId} className="text-xs text-muted-foreground">
          {t('components.RepositoryClaudeAccountSection.selectLabel', 'Account for new sessions')}
        </span>
        <Select
          value={value}
          onValueChange={(next) => {
            const accountId = next === SELECTION_VALUE ? null : next
            void setClaudeProjectDefault(repo.id, accountId).catch((error: unknown) =>
              toast.error(
                t(
                  'components.RepositoryClaudeAccountSection.saveFailed',
                  "Couldn't save this project's Claude account"
                ),
                { description: error instanceof Error ? error.message : String(error) }
              )
            )
          }}
        >
          <SelectTrigger size="sm" className="w-full" aria-labelledby={selectLabelId}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {removed && picked ? (
              <SelectItem value={picked} disabled>
                {t('components.RepositoryClaudeAccountSection.removed', 'Removed account')}
              </SelectItem>
            ) : null}
            <SelectItem value={SELECTION_VALUE}>
              {t('components.RepositoryClaudeAccountSection.followSelection', 'Selected account')}
            </SelectItem>
            {choices.map((account) => (
              <SelectItem key={account.id} value={account.id}>
                {getManagedAccountInlineLabel({
                  email: account.email,
                  displayName: getManagedAccountDisplayName(names, 'claude', account.id)
                })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {removed ? (
          <p className="text-xs text-muted-foreground">
            {t(
              'components.RepositoryClaudeAccountSection.removedNote',
              "This project default is a removed account, so new Claude sessions and plain terminals in this project won't start. Pick another saved account, or Selected account."
            )}
          </p>
        ) : null}
      </div>
    </SearchableSetting>
  )
}

/** The host edits one project's entry against its current map, so two edits close together (this
 *  row and `orca account default`) can't overwrite each other's projects. */
async function setClaudeProjectDefault(repoId: string, accountId: string | null): Promise<void> {
  await callRuntimeRpc({ kind: 'local' }, 'accounts.setClaudeWorkspaceDefault', {
    repo: `id:${repoId}`,
    account: accountId
  })
  await appStoreActions.fetchSettings({ deferOwnerWorktreeVisibilityDefaults: true })
}
