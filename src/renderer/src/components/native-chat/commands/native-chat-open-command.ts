// Which command's output each chat pane shows in its sheet; session-only, never persisted.

import { useCallback, useSyncExternalStore } from 'react'
import {
  nativeChatCommandSubjectKey,
  type NativeChatCommandOutputSubject
} from './native-chat-command-output-poll'

/** The open command and its row's words. */
export type NativeChatOpenCommand = {
  subject: NativeChatCommandOutputSubject
  label: string
}

export { nativeChatCommandSubjectKey }

const openByPane = new Map<string, NativeChatOpenCommand>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function publish(): void {
  for (const listener of listeners) {
    listener()
  }
}

/** `paneKey` is the chat's status pane key; null closes the command view. */
export function openNativeChatCommand(paneKey: string, open: NativeChatOpenCommand | null): void {
  const current = openByPane.get(paneKey)
  if (
    (current ? nativeChatCommandSubjectKey(current.subject) : null) ===
    (open ? nativeChatCommandSubjectKey(open.subject) : null)
  ) {
    return
  }
  if (open === null) {
    openByPane.delete(paneKey)
  } else {
    openByPane.set(paneKey, open)
  }
  publish()
}

export function closeNativeChatCommand(paneKey: string): void {
  openNativeChatCommand(paneKey, null)
}

/** A closed or replaced chat tab takes its panes' open commands with it. */
export function retireNativeChatCommandViews(tabId: string): void {
  let retired = false
  for (const paneKey of openByPane.keys()) {
    if (paneKey.startsWith(`${tabId}:`)) {
      openByPane.delete(paneKey)
      retired = true
    }
  }
  if (retired) {
    publish()
  }
}

export function useNativeChatOpenCommand(paneKey: string): NativeChatOpenCommand | null {
  const read = useCallback(() => openByPane.get(paneKey) ?? null, [paneKey])
  return useSyncExternalStore(subscribe, read, read)
}
