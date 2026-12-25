// FORK-ONLY (NellyWhads/orca fork-main), never upstream: this build runs Claude, and asks Anthropic
// anything, only on a Claude account added in Settings. It never starts a `claude` process on, sends a
// request for, or writes the config of this Mac's own Claude sign-in (~/.claude, ~/.claude.json).
import { basename, join, resolve, sep } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { isForkIdentityActive } from '../../shared/fork-identity/f-orca-identity'
import type { runClaudeCommandProcess } from '../claude-accounts/sign-in/claude-command-process'

export const SYSTEM_CLAUDE_REFUSAL =
  'This build uses Claude only through a Claude account added in Settings › Accounts, never this ' +
  'Mac’s own Claude sign-in. Add and select a Claude account, then start a new chat.'

/** Where Orca keeps the homes of the Claude accounts added in Settings. */
function managedClaudeHomesRoot(): string | null {
  const fromEnv = process.env.ORCA_USER_DATA_PATH?.trim()
  const userData = hasAppEnvironment() ? getAppEnvironment().getPath('userData') : fromEnv
  return userData ? resolve(userData, 'claude-profiles') : null
}

/** True only for a path inside an added account's home; ~/.claude and unset are never managed. */
export function isManagedClaudePath(path: string | null | undefined): boolean {
  const root = managedClaudeHomesRoot()
  return !!root && !!path?.trim() && resolve(path).startsWith(root + sep)
}

/** True when the guard is on and `path` is not inside an added account's home. */
export function refusesSystemClaudePath(path: string | null | undefined): boolean {
  return isForkIdentityActive() && !isManagedClaudePath(path)
}

/** The refusal to reject with when `path` is not an added account's home, else null. */
export function systemClaudePathRefusal(path: string | null | undefined): Error | null {
  return refusesSystemClaudePath(path) ? new Error(SYSTEM_CLAUDE_REFUSAL) : null
}

/** Sign-in and account commands run only in an added account's own home; WSL homes are not checked. */
export function systemClaudeCommandHomeRefusal(home: {
  windowsPath: string
  wslDistro: string | null
}): Error | null {
  return home.wslDistro === null ? systemClaudePathRefusal(home.windowsPath) : null
}

/** `run`, refusing first for a command home that is not an added account's. */
export function refusingSystemClaudeHome(
  run: typeof runClaudeCommandProcess
): typeof runClaudeCommandProcess {
  return (args, config, ...rest) => {
    const refusal = systemClaudeCommandHomeRefusal(config)
    return refusal ? Promise.reject(refusal) : run(args, config, ...rest)
  }
}

/** A launch with no added account to route to runs on this Mac's own sign-in, so the fork refuses it. */
export function assertRoutedClaudeLaunch<Profile>(profile: Profile | null): Profile | null {
  if (!profile && isForkIdentityActive()) {
    throw new Error(SYSTEM_CLAUDE_REFUSAL)
  }
  return profile
}

const CLAUDE_PROGRAM = /^claude(?:\.exe|\.cmd)?$/i

/** Claude Code itself, run directly or as a script; OpenClaude and other CLIs are not it. */
export function isClaudeCodeProgram(command: string, args: readonly string[] = []): boolean {
  return [command, args[0] ?? ''].some(
    (part) =>
      CLAUDE_PROGRAM.test(basename(part)) ||
      part.replaceAll('\\', '/').includes('/@anthropic-ai/claude-code/')
  )
}

/** A Claude Code child may run only with an added account's home as its CLAUDE_CONFIG_DIR. */
export function refusesSystemClaudeProcess(
  command: string,
  args: readonly string[],
  env: Record<string, string | undefined>
): boolean {
  return isClaudeCodeProgram(command, args) && refusesSystemClaudePath(env.CLAUDE_CONFIG_DIR)
}

/** Points `claude --version` at an empty folder of ours, so it can't read this machine's own sign-in. */
export function withoutSystemClaudeSignIn(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const root = managedClaudeHomesRoot()
  return root && refusesSystemClaudePath(env.CLAUDE_CONFIG_DIR)
    ? { ...env, CLAUDE_CONFIG_DIR: join(root, '.version-check') }
    : env
}

export function assertNoSystemClaudeProcess(
  command: string,
  args: readonly string[],
  env: Record<string, string | undefined>
): void {
  if (refusesSystemClaudeProcess(command, args, env)) {
    throw new Error(SYSTEM_CLAUDE_REFUSAL)
  }
}
