import { isEditableTarget } from '@/lib/text-input/focus/editable-target'
import { closeNativeChatCommand } from './native-chat-open-command'

/** The command sheet's own Esc, which still closes it after a root handler claimed the key for itself. */
export function closeOpenNativeChatCommandOnEscape(
  event: React.KeyboardEvent,
  paneKey: string
): void {
  const target = event.target
  if (
    event.key !== 'Escape' ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    !(target instanceof Element) ||
    isEditableTarget(target)
  ) {
    return
  }
  // A menu or dialog inside the sheet takes its own Esc; the sheet is itself a dialog.
  const owner = target.closest('[role="menu"], [role="dialog"], [role="listbox"]')
  if (owner !== null && owner !== event.currentTarget) {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  closeNativeChatCommand(paneKey)
}
