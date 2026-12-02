// FORK-ONLY (NellyWhads/orca fork-main), never upstream: every fork build is "NellyWhads Orca", an app
// that runs beside the official Orca and never shares its state. The packaging half of this identity
// (name, bundle id, userData, no URL scheme) lives in config/fork-identity/nellywhads-orca-identity.cjs.

/** Home-folder state root, in place of the official Orca's `~/.orca`. */
const FORK_HOME_STATE_DIR_NAME = '.orca-nellywhads'

/** Preferred mobile-pairing port, clear of Orca's 6768 and the local flavor apps' 6850 and 6890. */
export const FORK_WS_PORT = 6930

/** Bundle id of this build's computer-use helper, so macOS privacy grants never merge with Orca's. */
export const FORK_COMPUTER_USE_BUNDLE_ID = 'local.nellywhads.orca.computer-use'

/** The helper id a permission reset falls back to, so it never clears the official Orca's grants. */
export function computerUseBundleId(upstreamId: string): string {
  return isForkIdentityActive() ? FORK_COMPUTER_USE_BUNDLE_ID : upstreamId
}

/**
 * On in every build. Off only under vitest, so upstream's unit tests keep asserting upstream behavior
 * and fork syncs rebase without test edits; a test opts in with ORCA_FORK_IDENTITY_IN_TESTS=1.
 */
export function isForkIdentityActive(): boolean {
  // The renderer bundle has no `process`; there the identity is simply on.
  const env = typeof process === 'undefined' ? undefined : process.env
  return env?.VITEST !== 'true' || env.ORCA_FORK_IDENTITY_IN_TESTS === '1'
}

/** `.orca-nellywhads` in this build; `.orca` only under upstream's unit tests. */
export function orcaHomeStateDirName(): string {
  return isForkIdentityActive() ? FORK_HOME_STATE_DIR_NAME : '.orca'
}

/** launchd label prefix for `orca serve` login items, clear of Orca's `com.stablyai.orca.serve`. */
export const FORK_SERVE_LAUNCHD_LABEL_PREFIX = 'local.nellywhads.orca.serve'

/** On-PATH name of the CLI shim, so installing it never replaces the official Orca's `orca`. */
export function macCliCommandName(): string {
  return isForkIdentityActive() ? 'orca-nellywhads' : 'orca'
}

/**
 * "Orca Agents" -> "NellyWhads Orca Agents" for a helper app nested in this build's bundle.
 * Keep in sync with forkHelperAppName in config/fork-identity/nellywhads-orca-identity.cjs.
 */
export function macHelperAppName(upstreamName: string): string {
  return isForkIdentityActive() ? `NellyWhads ${upstreamName}` : upstreamName
}
