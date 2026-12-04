import { UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { useNativeChatSessionAccount } from './use-native-chat-session-account'

const FOLLOW_SELECTION = 'follow-selection'

/** Which Claude account this chat runs on, and a switch that changes this chat only. */
export function NativeChatAccountMenu({
  target,
  sessionId,
  agent
}: {
  target: RuntimeClientTarget
  sessionId: string | null | undefined
  agent: string | null | undefined
}): React.JSX.Element | null {
  const t = useTranslate()
  const account = useNativeChatSessionAccount(target, sessionId, agent)
  if (!account) {
    return null
  }
  const pinned = account.accounts.find((entry) => entry.id === account.pinnedId)
  // A pin on a removed account refuses to launch; saying "Selected account" would hide that.
  const removed = account.pinnedId !== null && !pinned
  const shown = removed
    ? t('components.native-chat.account.removed', 'Removed account')
    : (pinned?.label ?? t('components.native-chat.account.followsSelection', 'Selected account'))
  const choose = (accountId: string | null): void => {
    account.choose(accountId).catch((error: unknown) => {
      toast.error(
        t('components.native-chat.account.chooseFailed', "Couldn't change this chat's account"),
        { description: error instanceof Error ? error.message : String(error) }
      )
    })
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="pane-title"
          size="xs"
          className="max-w-48"
          aria-label={t(
            'components.native-chat.account.menuLabel',
            'Account for this chat: {{account}}',
            {
              account: shown
            }
          )}
          onClick={(event) => event.stopPropagation()}
        >
          <UserRound className="size-3" />
          <span className="truncate">{shown}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60">
        <DropdownMenuLabel>
          {t('components.native-chat.account.heading', 'Account for this chat')}
          {account.working ? (
            <span className="block text-xs font-normal text-muted-foreground">
              {t(
                'components.native-chat.account.nextMessage',
                'This turn finishes on its current account. A change applies from the next message.'
              )}
            </span>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={account.pinnedId ?? FOLLOW_SELECTION}
          onValueChange={(value) => choose(value === FOLLOW_SELECTION ? null : value)}
        >
          {removed && account.pinnedId ? (
            <DropdownMenuRadioItem value={account.pinnedId} disabled>
              {shown}
            </DropdownMenuRadioItem>
          ) : null}
          <DropdownMenuRadioItem value={FOLLOW_SELECTION}>
            {t('components.native-chat.account.followSelection', 'Follow the selected account')}
          </DropdownMenuRadioItem>
          {account.accounts.map((entry) => (
            <DropdownMenuRadioItem key={entry.id} value={entry.id}>
              <span className="truncate">{entry.label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
