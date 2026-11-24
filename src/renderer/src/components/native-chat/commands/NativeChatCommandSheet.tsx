import { createContext, use, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { NativeChatSubagentSheetHost } from '../subagents/NativeChatSubagentSheetLayer'
import { trapNativeChatSubagentSheetTab } from '../subagents/native-chat-subagent-sheet-tab'
import { closeOpenNativeChatCommandOnEscape } from './native-chat-command-escape'

/** The open command's header (state, Stop, Close) and the id its title carries, from the chat that owns the roster. */
export const NativeChatCommandSheetHeaderContext = createContext<{
  titleId: string
  header: React.ReactNode
} | null>(null)

// The subagent sheet's size: 80% of the pane, at least 320px; a pane under 400px tall gives it all of it.
const SHEET_STYLE: React.CSSProperties = {
  height: 'max(80%, min(100%, calc((400px - 100%) * 1000)))',
  minHeight: 'min(320px, 100%)'
}

/** A command's output, slid up over its chat pane like a subagent's sheet, and above one when opened from it. */
export function NativeChatCommandSheet({
  paneKey,
  onClose,
  children
}: {
  paneKey: string
  onClose: () => void
  children: React.ReactNode
}): React.JSX.Element | null {
  const host = use(NativeChatSubagentSheetHost)
  const chrome = use(NativeChatCommandSheetHeaderContext)
  const sheetRef = useRef<HTMLDivElement>(null)
  const element = host?.element ?? null
  const setShown = host?.setShown
  useLayoutEffect(() => {
    if (!element) {
      return undefined
    }
    setShown?.(true)
    return () => setShown?.(false)
  }, [element, setShown])
  // Opening lands on the sheet; closing hands focus back to what opened it, while that can still take it.
  useLayoutEffect(() => {
    const sheet = sheetRef.current
    if (!sheet) {
      return undefined
    }
    const opener = document.activeElement
    if (!sheet.contains(opener)) {
      sheet.focus({ preventScroll: true })
    }
    return () => {
      const active = document.activeElement
      if (
        (active === null || active === document.body || sheet.contains(active)) &&
        opener instanceof HTMLElement &&
        opener.isConnected
      ) {
        // The pane leaves inert a commit later.
        requestAnimationFrame(() => {
          if (opener.closest('[inert]') === null) {
            opener.focus({ preventScroll: true })
          }
        })
      }
    }
  }, [element])
  if (!element) {
    return null
  }
  return createPortal(
    <>
      <div
        aria-hidden
        className="absolute inset-0 z-50 bg-black/35 animate-in fade-in-0 duration-[220ms] motion-reduce:animate-none"
        onClick={onClose}
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        {...(chrome ? { 'aria-labelledby': chrome.titleId } : {})}
        tabIndex={-1}
        data-native-chat-command-sheet={paneKey}
        onKeyDown={(event) => {
          trapNativeChatSubagentSheetTab(event, event.currentTarget)
          closeOpenNativeChatCommandOnEscape(event, paneKey)
        }}
        style={SHEET_STYLE}
        className="absolute inset-x-0 bottom-0 z-50 flex max-h-full flex-col overflow-hidden rounded-t-[14px] border-t border-chat-composer-border bg-chat-sheet [--chat-pane:var(--chat-sheet)] shadow-[0_-10px_30px_rgba(0,0,0,0.25)] outline-none animate-in slide-in-from-bottom duration-[220ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:animate-none"
      >
        {chrome?.header}
        {children}
      </div>
    </>,
    element
  )
}
