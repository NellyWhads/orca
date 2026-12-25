// FORK-ONLY (NellyWhads/orca fork-main), never upstream: every packaged fork build is "F-Orca", which
// installs and runs beside the official Orca. The runtime half (its ~/.orca-nellywhads root, pairing
// port, hooks, updater, telemetry, Claude sign-in guard) is src/shared/fork-identity/f-orca-identity.ts.
//
// The build was first called "NellyWhads Orca". Only the names people see moved to F-Orca; the ids
// that key existing data keep the old spelling so an installed copy upgrades in place:
// - bundle ids stay local.nellywhads.orca*, so macOS privacy grants and launchd items carry over;
// - the package name stays nellywhads-orca, which names userData and the safeStorage keychain item.

// Keep in sync with FORK_APP_BUNDLE_ID in the runtime module.
const FORK_APP_ID = 'local.nellywhads.orca'
const FORK_PRODUCT_NAME = 'F-Orca'
// Electron names userData ("~/Library/Application Support/nellywhads-orca") and the safeStorage keychain
// item ("nellywhads-orca Safe Storage") after this. Renaming it strands every saved credential.
const FORK_PACKAGE_NAME = 'nellywhads-orca'
// Keep in sync with FORK_COMPUTER_USE_BUNDLE_ID in the runtime module.
const FORK_COMPUTER_USE_BUNDLE_ID = 'local.nellywhads.orca.computer-use'
const FORK_MENU_BAR_BUNDLE_ID = 'local.nellywhads.orca.menu-bar'
// deb/rpm package name, apart from the official orca-ide. Keep in sync with linuxDebPackageName.
const FORK_LINUX_PACKAGE_NAME = 'f-orca'
// electron-builder installs deb/rpm under /opt/<sanitized productName>.
const FORK_LINUX_INSTALL_DIR = `/opt/${FORK_PRODUCT_NAME}`

// They touch only /opt/F-Orca and /usr/bin/f-orca, never the official package's.
const FORK_LINUX_INSTALL_SCRIPTS = {
  afterInstall: 'config/fork-identity/linux-after-install.sh',
  afterRemove: 'config/fork-identity/linux-after-remove.sh'
}

// SSH hosts F-Orca can set up; build-linux-server-template.sh builds these. A template may carry more.
const FORK_SERVER_TEMPLATE_TARGETS = ['linux-x64-glibc', 'linux-arm64-glibc']

/** The targets a packaged template must hold: the fork's plus any other it carries; all under upstream's tests. */
function packagedServerTemplateTargets(allTargets, carriedTargets, env = process.env) {
  if (env.VITEST === 'true' && env.ORCA_FORK_IDENTITY_IN_TESTS !== '1') {
    return allTargets
  }
  return allTargets.filter(
    (target) => FORK_SERVER_TEMPLATE_TARGETS.includes(target) || carriedTargets.includes(target)
  )
}

/**
 * "Orca Agents" -> "F-Orca Agents". macOS names a nested app by its folder in the Accessibility and
 * Screen Recording lists, permission prompts and Activity Monitor, so the folder, plist name and
 * executable all carry it. Keep in sync with macHelperAppName in the runtime module.
 */
function forkHelperAppName(upstreamName) {
  return `F-${upstreamName}`
}

/** @param {import('electron-builder').Configuration} base */
function applyFOrcaIdentity(base) {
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
    },
    // Own binary, desktop file and icon names, so both packages install side by side.
    linux: { ...base.linux, executableName: FORK_LINUX_PACKAGE_NAME },
    deb: {
      ...base.deb,
      ...FORK_LINUX_INSTALL_SCRIPTS,
      packageName: FORK_LINUX_PACKAGE_NAME,
      artifactName: `${FORK_LINUX_PACKAGE_NAME}_\${version}_\${arch}.\${ext}`
    },
    rpm: {
      ...base.rpm,
      ...FORK_LINUX_INSTALL_SCRIPTS,
      packageName: FORK_LINUX_PACKAGE_NAME,
      artifactName: `${FORK_LINUX_PACKAGE_NAME}-\${version}.\${arch}.\${ext}`
    }
  }
}

module.exports = {
  applyFOrcaIdentity,
  forkHelperAppName,
  FORK_COMPUTER_USE_BUNDLE_ID,
  FORK_LINUX_INSTALL_DIR,
  FORK_LINUX_PACKAGE_NAME,
  FORK_MENU_BAR_BUNDLE_ID,
  FORK_PRODUCT_NAME,
  packagedServerTemplateTargets
}
