import {
  isForkIdentityActive,
  orcaUserDataDirName
} from '../../shared/fork-identity/f-orca-identity'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { homedir, platform } from 'node:os'
import { join } from 'node:path'

// Use the environment port for plain Node hosts. Keep userData/logs on macOS
// because Electron’s logs path would strand existing bundles.
function getUserDataDir(): string {
  if (hasAppEnvironment()) {
    return getAppEnvironment().getPath('userData')
  }
  const home = homedir()
  const name = isForkIdentityActive() ? orcaUserDataDirName() : 'Orca'
  if (platform() === 'darwin') {
    return join(home, 'Library', 'Application Support', name)
  }
  if (platform() === 'win32') {
    return join(process.env.APPDATA?.trim() || home, name)
  }
  return join(home, '.config', name)
}

export function getLogsDirectory(): string {
  return join(getUserDataDir(), 'logs')
}

export function getTraceFilePath(): string {
  return join(getLogsDirectory(), 'main.trace.ndjson')
}

export function getOrcadTraceFilePath(): string {
  return join(getLogsDirectory(), 'orcad.trace.ndjson')
}

export function getDaemonLogFilePath(): string {
  return join(getLogsDirectory(), 'daemon.log')
}
