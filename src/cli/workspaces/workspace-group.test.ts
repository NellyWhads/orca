import { afterEach, expect, it, vi } from 'vitest'
import { normalizeCommandPositionals, parseArgs } from '../arguments/args'
import { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'
import { WORKSPACE_GROUP_HANDLERS } from './workspace-group'
import { WORKSPACE_GROUP_MANIFEST_PATH } from './workspace-group-members'
import { WORKSPACE_GROUP_COMMAND_SPECS } from '../specs/workspace-group'
import {
  FOLDER_WORKSPACE_UNIQUE_ID_MUTATION_RUNTIME_CAPABILITY,
  WORKTREE_SET_FOLDER_PARENT_RUNTIME_CAPABILITY
} from '../../shared/remote-runtime/protocol/worktree-runtime-capabilities'

const ALL_CAPABILITIES = [
  FOLDER_WORKSPACE_UNIQUE_ID_MUTATION_RUNTIME_CAPABILITY,
  WORKTREE_SET_FOLDER_PARENT_RUNTIME_CAPABILITY
]
const MUTATIONS = [
  'projectGroup.create',
  'folderWorkspace.create',
  'folderWorkspace.delete',
  'worktree.create',
  'worktree.set',
  'worktree.rm',
  'files.write',
  'files.writeBase64'
]

const field = (params: unknown, key: 'repo' | 'parentWorkspace' | 'contentBase64'): unknown =>
  params && typeof params === 'object' && key in params ? params[key] : undefined

function fakeHost(capabilities: string[], contextFolderExists = true) {
  const client = new RuntimeClient(process.cwd())
  const calls: { method: string; params: unknown }[] = []
  const ok = (result: unknown) => ({
    id: 'call',
    ok: true as const,
    result,
    _meta: { runtimeId: 'host' }
  })
  vi.spyOn(client, 'call').mockImplementation(async (method, params) => {
    calls.push({ method, params })
    switch (method) {
      case 'status.get':
        return ok({ capabilities })
      case 'projectGroup.list':
        return ok({ groups: [] })
      case 'folderWorkspace.getPathStatus':
        return ok({
          status: contextFolderExists
            ? { path: '/notes/checkout', exists: true }
            : { path: '/notes/checkout', exists: false, reason: 'missing' }
        })
      case 'projectGroup.create':
        return ok({
          group: { id: 'tasks', name: 'Tasks', parentPath: null, createdFrom: 'manual' }
        })
      case 'folderWorkspace.create':
        return ok({ folderWorkspace: { id: 'task' } })
      case 'worktree.create':
        if (field(params, 'repo') === 'name:web') {
          throw new RuntimeClientError('repo_not_found', 'No repo matches name:web')
        }
        return ok({
          worktree: { id: 'api::/w/api', path: '/w/api', branch: 'checkout' },
          workspaceLineage: { parentWorkspaceKey: field(params, 'parentWorkspace') },
          warnings: []
        })
      case 'worktree.ps':
        return ok({
          worktrees: [
            {
              workspaceKind: 'folder-workspace',
              worktreeId: 'folder:task',
              displayName: 'checkout',
              path: '/notes/checkout',
              repo: 'Tasks',
              hostId: 'local',
              childWorktreeIds: ['api::/w/api'],
              parentWorktreeId: null
            },
            {
              workspaceKind: 'git',
              worktreeId: 'api::/w/api',
              repoId: 'api',
              repo: 'api',
              path: '/w/api',
              branch: 'checkout',
              displayName: 'checkout',
              parentWorktreeId: null,
              workspaceLineage: { parentWorkspaceKey: 'folder:task' },
              linkedPR: null
            }
          ],
          totalCount: 2,
          truncated: false
        })
      case 'files.writeBase64':
        return ok({ ok: true })
      default:
        throw new Error(`unexpected ${method}`)
    }
  })
  return { client, calls }
}

function createFlags(): Map<string, string | boolean> {
  const argv = [
    'workspace',
    'group',
    'create',
    '--name',
    'checkout',
    '--context-folder',
    '/notes/checkout',
    '--repo',
    'name:api',
    '--repo',
    'name:web'
  ]
  const specs = WORKSPACE_GROUP_COMMAND_SPECS
  return normalizeCommandPositionals(
    specs,
    parseArgs(
      argv,
      specs.map((spec) => spec.path),
      specs
    )
  ).flags
}

afterEach(() => {
  vi.restoreAllMocks()
  process.exitCode = undefined
})

it('keeps the members that were created when another repo fails, and exits 1', async () => {
  const { client, calls } = fakeHost(ALL_CAPABILITIES)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  await WORKSPACE_GROUP_HANDLERS['workspace group create']!({
    client,
    cwd: process.cwd(),
    flags: createFlags(),
    json: true
  })
  const output = JSON.parse(String(log.mock.calls[0]![0])).result
  expect(output.results).toEqual([
    { repo: 'name:api', ok: true, worktreeId: 'api::/w/api', path: '/w/api', branch: 'checkout' },
    {
      repo: 'name:web',
      ok: false,
      error: { code: 'repo_not_found', message: 'No repo matches name:web' }
    }
  ])
  expect(process.exitCode).toBe(1)
  // Nothing is rolled back.
  expect(calls.map((call) => call.method)).not.toContain('folderWorkspace.delete')
  expect(calls.map((call) => call.method)).not.toContain('worktree.rm')
  expect(
    calls.filter((call) => call.method === 'worktree.create').map((call) => call.params)
  ).toMatchObject([
    { repo: 'name:api', parentWorkspace: 'folder:task' },
    { repo: 'name:web', parentWorkspace: 'folder:task' }
  ])
  const manifestWrite = calls.find((call) => call.method === 'files.writeBase64')?.params
  expect(manifestWrite).toMatchObject({
    worktree: 'folder:task',
    expectedExecutionHostId: 'local',
    relativePath: WORKSPACE_GROUP_MANIFEST_PATH
  })
  const manifest = JSON.parse(
    Buffer.from(String(field(manifestWrite, 'contentBase64')), 'base64').toString('utf8')
  )
  expect(manifest.members).toEqual([
    { repo: 'api', repoId: 'api', branch: 'checkout', path: '/w/api', worktreeId: 'api::/w/api' }
  ])
})

it('refuses on a host without folder parents before changing anything', async () => {
  const { client, calls } = fakeHost([FOLDER_WORKSPACE_UNIQUE_ID_MUTATION_RUNTIME_CAPABILITY])
  await expect(
    WORKSPACE_GROUP_HANDLERS['workspace group create']!({
      client,
      cwd: process.cwd(),
      flags: createFlags(),
      json: true
    })
  ).rejects.toMatchObject({ code: 'incompatible_runtime' })
  expect(calls.filter((call) => MUTATIONS.includes(call.method))).toEqual([])
})

it('refuses a missing context folder without leaving an empty Tasks group', async () => {
  const { client, calls } = fakeHost(ALL_CAPABILITIES, false)
  await expect(
    WORKSPACE_GROUP_HANDLERS['workspace group create']!({
      client,
      cwd: process.cwd(),
      flags: createFlags(),
      json: true
    })
  ).rejects.toMatchObject({ code: 'invalid_argument' })
  expect(calls.filter((call) => MUTATIONS.includes(call.method))).toEqual([])
})
