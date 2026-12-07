import { dirname, join } from 'node:path'
import { isDirectory } from '../claude-profile-homes'
// Keep the router setup graph out of scan workers.
import type { ClaudeProfileRouter } from './claude-profile-router'
import type { ClaudeWslProfileRouter } from '../wsl/claude-profile-wsl-router'
import type { ClaudeAccountSelectionTarget } from '../../selection/runtime-selection'
import type { ClaudeObservedConfigDirs } from './claude-observed-config-dirs'
import { ClaudePaneAccountPins } from './claude-pane-account-pins'
import {
  CLAUDE_ACCOUNT_REQUEST_ENV,
  decodeAgentAccountRequest,
  type AgentAccountChoice
} from '../../../../shared/agent-accounts/agent-account-choice'
import { claudeAccountRequestUnreadable } from './claude-profile-launch-errors'
import { pinClaudeLaunchPointer } from './claude-profile-account-choice'

let installed: ClaudeProfileRouter | undefined
let paneAccountPins: ClaudePaneAccountPins | undefined

/** Installed only in the desktop process. */
export function installClaudeProfileRouter(router: ClaudeProfileRouter | undefined): void {
  installed = router
  paneAccountPins = undefined
}

/** Panes spawned pinned to an account; a global switch leaves them where they are. */
/** A pane starting again in place, or one whose host is only lost, keeps its account; any other
 *  exit ends its pin. A closed pane also drops the account its saved layout restores with. */
export function forgetClaudePaneAccountPin(
  ptyId: string,
  exit: { paneRespawning?: boolean; hostLost?: boolean },
  closedPane?: { paneKey: string; tabId: string } | null
): void {
  if (!exit.paneRespawning && !exit.hostLost) {
    void getClaudePaneAccountPins()?.forget(ptyId)
  }
  if (closedPane) {
    void getClaudePaneAccountPins()?.forgetSavedPane(
      closedPane.paneKey.slice(closedPane.tabId.length + 1)
    )
  }
}

export function getClaudePaneAccountPins(): ClaudePaneAccountPins | undefined {
  const pointer = installed?.pointerPath
  if (!paneAccountPins && pointer) {
    paneAccountPins = new ClaudePaneAccountPins(
      join(dirname(dirname(pointer)), 'claude-profile-pins')
    )
  }
  return paneAccountPins
}

export function getClaudeProfileRouter(): ClaudeProfileRouter | undefined {
  return installed
}

let installedObserved: ClaudeObservedConfigDirs | undefined

export function installClaudeObservedConfigDirs(dirs: ClaudeObservedConfigDirs | undefined): void {
  installedObserved = dirs
}

export function getClaudeObservedConfigDirs(): ClaudeObservedConfigDirs | undefined {
  return installedObserved
}

let installedWsl: ClaudeWslProfileRouter | undefined

export function installClaudeWslProfileRouter(router: ClaudeWslProfileRouter | undefined): void {
  installedWsl = router
}

export function getClaudeWslProfileRouter(): ClaudeWslProfileRouter | undefined {
  return installedWsl
}

export function withClaudeProfileTerminalEnv<Env extends Record<string, string> | undefined>(
  env: Env,
  target: ClaudeAccountSelectionTarget,
  choice?: AgentAccountChoice
): Env | Record<string, string> {
  // WSL lanes route through their guest pointer; a host pin there would name a host path.
  const profileEnv = installed?.terminalEnv(target, target.runtime === 'wsl' ? undefined : choice)
  return profileEnv ? { ...env, ...profileEnv } : env
}

/** Splits a spawn's account request off its env, so the pane never passes it to its own children. */
export function takeClaudeAccountRequest(env: Record<string, string> | undefined): {
  env: Record<string, string> | undefined
  accountChoice: AgentAccountChoice | undefined
} {
  if (!env || !Object.hasOwn(env, CLAUDE_ACCOUNT_REQUEST_ENV)) {
    return { env, accountChoice: undefined }
  }
  const { [CLAUDE_ACCOUNT_REQUEST_ENV]: request, ...rest } = env
  const accountChoice = decodeAgentAccountRequest(request)
  // A request that names no readable account refuses; dropping it would run the selection.
  if (!accountChoice) {
    throw claudeAccountRequestUnreadable()
  }
  return { env: rest, accountChoice }
}

/** Points a pinned host pane at its account before its shell can run `claude`; a WSL pane keeps
 *  its guest pointer. */
export async function pinClaudeTerminalPointer(
  choice: AgentAccountChoice | undefined,
  target: ClaudeAccountSelectionTarget
): Promise<void> {
  if (choice && installed && target.runtime !== 'wsl') {
    await pinClaudeLaunchPointer(installed, choice, installed.envReady)
  }
}

/** The user's CLAUDE_CONFIG_DIR from the login shell, folders Orca saw Claude use, and account homes. */
export function claudeProfileHistoryDirs(surface: 'projects' | 'transcripts'): string[] {
  const homes = [
    installed?.userConfigDir(),
    ...(installedObserved?.list() ?? []),
    ...(installed?.accountHomes() ?? [])
  ].filter((home): home is string => Boolean(home))
  const dirs = homes.map((home) => join(home, surface)).filter(isDirectory)
  return dirs.filter((dir, index) => dirs.indexOf(dir) === index)
}
