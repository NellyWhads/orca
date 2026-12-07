import { expect, it } from 'vitest'
import { buildRuntimeWorktreePsSummaries } from './runtime-worktree-ps-summaries'
import type { RuntimeStore } from '../../construction/runtime-store-contract'
import type { ResolvedWorktree } from '../catalog/runtime-worktree-path-identity'
import {
  findFolderWorkspaceRow,
  getFolderAttachedWorktrees
} from '../../../../../mobile/src/source-control/folder/mobile-folder-attached-worktrees'
import type { Worktree as PhoneRow } from '../../../../../mobile/src/worktree/workspace-list/workspace-list-types'

function worktree(id: string, parentWorktreeId: string | null = null): ResolvedWorktree {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the summaries read only these fields of a row.
  return {
    id,
    repoId: id.split('::')[0]!,
    path: id.split('::')[1]!,
    branch: `feature/${id}`,
    displayName: id,
    isArchived: false,
    isMainWorktree: false,
    linkedIssue: null,
    parentWorktreeId,
    childWorktreeIds: [],
    lineage: null
  } as unknown as ResolvedWorktree
}

function taskGroupRows() {
  const lineage = (parent: string) => ({
    parentWorkspaceKey: parent,
    origin: 'manual',
    capture: { source: 'user', confidence: 'explicit' },
    createdAt: 1
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the summaries read only these store methods.
  const store = {
    getRepos: () => [],
    getAllWorktreeMeta: () => ({}),
    getProjectGroups: () => [{ id: 'tasks', name: 'Tasks', parentPath: null }],
    getFolderWorkspaces: () => [
      { id: 'task', projectGroupId: 'tasks', name: 'Checkout', folderPath: '/notes/checkout' },
      { id: 'other', projectGroupId: 'tasks', name: 'Other', folderPath: '/notes/other' }
    ],
    getAllWorkspaceLineage: () => ({
      'worktree:api::/w/api': lineage('folder:task'),
      'worktree:web::/w/web': lineage('folder:task'),
      // A worktree parent outranks a folder edge, as the sidebar places it.
      'worktree:docs::/w/docs': lineage('folder:task')
    })
  } as unknown as RuntimeStore
  return buildRuntimeWorktreePsSummaries({
    store,
    resolvedWorktrees: [
      worktree('api::/w/api'),
      worktree('web::/w/web'),
      worktree('docs::/w/docs', 'api::/w/api')
    ],
    platformByRepoId: new Map()
  })
}

it('lists the worktrees nested under a folder workspace as its children', () => {
  const summaries = taskGroupRows()
  const childrenOf = (key: string) =>
    [...summaries.values()].find((row) => row.worktreeId === key)?.childWorktreeIds
  expect(childrenOf('folder:task')).toEqual(['api::/w/api', 'web::/w/web'])
  expect(childrenOf('folder:other')).toEqual([])
})

it('sends rows the phone nests under the folder workspace', () => {
  const rows: PhoneRow[] = JSON.parse(JSON.stringify([...taskGroupRows().values()]))
  const folder = findFolderWorkspaceRow(rows, 'folder:task', undefined)!
  const attached = getFolderAttachedWorktrees(rows, folder).map((row) => row.worktreeId)
  // The phone also lists a member's own child worktree.
  expect(attached.sort()).toEqual(['api::/w/api', 'docs::/w/docs', 'web::/w/web'])
})
