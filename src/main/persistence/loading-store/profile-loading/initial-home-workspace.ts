import { homedir } from 'node:os'
import { createInitialFolderWorkspaceState } from '../../../../shared/folder-workspaces/initial-folder-workspace-state'
import { isForkIdentityActive } from '../../../../shared/fork-identity/nellywhads-orca-identity'
import type { PersistedState } from '../../../../shared/orca-profiles/persisted-state-types'
import { createLocalProjectRecord } from '../../../workspaces/catalog/local-project-record'

export function createInitialHomeWorkspaceState(state: PersistedState): PersistedState {
  // Fork identity: no auto-added home workspace, so no chat opens (and probes Claude's models on this
  // Mac's own sign-in) by itself at first launch. The user adds a folder to start.
  if (isForkIdentityActive()) {
    return state
  }
  const home = createLocalProjectRecord({ path: homedir(), kind: 'folder', displayName: '~' })
  return createInitialFolderWorkspaceState(state, home)
}
