// Shared profile state root: standard setups share `~/.orca`, isolated profiles stay under `<userData>`.
import {
  isForkIdentityActive,
  orcaHomeStateDirName,
  orcaMachineDataDirName,
  orcaXdgDataDirName
} from '../../shared/fork-identity/f-orca-identity'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { normalizeRuntimePathForComparison } from '../../shared/file-access/cross-platform-path'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'

export type ProfileStatePaths = {
  userData: string
  appData: string
  home: string
  xdgDataHome?: string
}

// A shared-home SSH server's per-machine data root, `~/.orca-<machine key prefix>`.
const isMachineDataRoot = (name: string): boolean =>
  name === orcaMachineDataDirName(/[a-f0-9]{8}$/u.exec(name)?.[0] ?? '')

function defaultAppDataPath(home: string): string {
  if (process.platform === 'darwin') {
    return join(home, 'Library', 'Application Support')
  }
  if (process.platform === 'win32') {
    return process.env.APPDATA || join(home, 'AppData', 'Roaming')
  }
  return process.env.XDG_CONFIG_HOME || join(home, '.config')
}

function resolveProfileStatePaths(userDataPath?: string): ProfileStatePaths {
  const home = homedir()
  const hasEnv = hasAppEnvironment()
  const userData =
    userDataPath ?? (hasEnv ? getCanonicalUserDataPath() : join(home, orcaHomeStateDirName()))
  const appData = hasEnv ? getAppEnvironment().getPath('appData') : defaultAppDataPath(home)
  return {
    userData,
    appData,
    home,
    xdgDataHome: process.env.XDG_DATA_HOME || undefined
  }
}

/** `~/.orca` for every profile a real setup runs on (desktop, shared dev, orcad's defaults,
 *  shared-home servers), `<userData>` for any other data folder so isolated runs stay self-contained. */
export function profileStateRoot(paths: ProfileStatePaths = resolveProfileStatePaths()): string {
  // Case-folded: app.setName can recase a default profile's path on case-insensitive disks.
  const comparable = (path: string) => normalizeRuntimePathForComparison(path).toLowerCase()
  const userData = comparable(paths.userData)
  const standardProfiles = [
    // FORK-ONLY: the official app's profiles are not ours; the F-Orca app keeps its state in userData.
    ...(isForkIdentityActive()
      ? []
      : ['orca', 'orca-dev'].map((name) => join(paths.appData, name))),
    join(paths.home, orcaHomeStateDirName()),
    ...(paths.xdgDataHome ? [join(paths.xdgDataHome, orcaXdgDataDirName())] : [])
  ].map(comparable)
  const machineDataRoot =
    comparable(dirname(paths.userData)) === comparable(paths.home) &&
    isMachineDataRoot(basename(userData))
  return standardProfiles.includes(userData) || machineDataRoot
    ? join(paths.home, orcaHomeStateDirName())
    : paths.userData
}

/** Connector state folder: `~/.orca/<connector>` on standard profiles, `<userData>/<connector>` otherwise. */
export function connectorStateFolder(
  connector: string,
  userDataPath?: string,
  paths?: Omit<ProfileStatePaths, 'userData'>
): string {
  const resolved = paths
    ? { ...paths, userData: userDataPath ?? join(paths.home, orcaHomeStateDirName()) }
    : resolveProfileStatePaths(userDataPath)
  return join(profileStateRoot(resolved), connector)
}
