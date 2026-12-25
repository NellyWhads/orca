// FORK-ONLY (NellyWhads/orca fork-main), never upstream.
import { posix } from 'node:path'

/** F-Orca's own app only, so its server never runs the official Orca's program. */
export function installedForkElectronCandidates(
  platform: NodeJS.Platform,
  homePath: string
): string[] {
  if (platform === 'darwin') {
    const executable = 'Applications/F-Orca.app/Contents/MacOS/F-Orca'
    return [`/${executable}`, posix.join(homePath, executable)]
  }
  return platform === 'linux' ? ['/opt/F-Orca/f-orca'] : []
}
