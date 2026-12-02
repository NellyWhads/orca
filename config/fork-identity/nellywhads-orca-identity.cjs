// FORK-ONLY (NellyWhads/orca fork-main), never upstream: every packaged fork build is "NellyWhads Orca",
// which installs and runs beside the official Orca. The runtime half (its ~/.orca-nellywhads root, pairing
// port, hooks, updater, telemetry, Claude sign-in guard) is src/shared/fork-identity/nellywhads-orca-identity.ts.

const FORK_APP_ID = 'local.nellywhads.orca'
const FORK_PRODUCT_NAME = 'NellyWhads Orca'
// Electron names userData after the packaged name: ~/Library/Application Support/nellywhads-orca.
const FORK_PACKAGE_NAME = 'nellywhads-orca'
// Keep in sync with FORK_COMPUTER_USE_BUNDLE_ID in the runtime module.
const FORK_COMPUTER_USE_BUNDLE_ID = 'local.nellywhads.orca.computer-use'
const FORK_MENU_BAR_BUNDLE_ID = 'local.nellywhads.orca.menu-bar'

/**
 * "Orca Agents" -> "NellyWhads Orca Agents". macOS names a nested app by its folder in the
 * Accessibility and Screen Recording lists, permission prompts and Activity Monitor, so the folder,
 * plist name and executable all carry it. Keep in sync with macHelperAppName in the runtime module.
 */
function forkHelperAppName(upstreamName) {
  return `NellyWhads ${upstreamName}`
}

/** @param {import('electron-builder').Configuration} base */
function applyNellyWhadsOrcaIdentity(base) {
  return {
    ...base,
    appId: FORK_APP_ID,
    productName: FORK_PRODUCT_NAME,
    extraMetadata: { ...base.extraMetadata, name: FORK_PACKAGE_NAME },
    // No orca:// scheme and no Open With entries: those belong to the installed Orca.
    protocols: [],
    publish: null,
    mac: {
      ...base.mac,
      fileAssociations: [],
      // No release feed, so no dmg or update zip; the app bundle is the deliverable.
      target: [{ target: 'dir', arch: ['arm64'] }],
      // Never signed with an identity in the keychain; ad-hoc signed after packaging.
      identity: null,
      hardenedRuntime: false,
      notarize: false
    }
  }
}

module.exports = {
  applyNellyWhadsOrcaIdentity,
  forkHelperAppName,
  FORK_COMPUTER_USE_BUNDLE_ID,
  FORK_MENU_BAR_BUNDLE_ID,
  FORK_PRODUCT_NAME
}
