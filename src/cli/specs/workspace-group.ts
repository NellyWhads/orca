import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

const GROUP_NOTE =
  'A workspace group is a folder workspace (the context folder for the task) with worktrees from any repos nested under it. Each member keeps its own branch, Source Control and PR checks, and the group shows in the sidebar, on the phone and in orca worktree ps.'
const MANIFEST_NOTE =
  "create, add and remove rewrite .orca/task-members.json in the context folder, listing each member's repo, branch and path for agents working there. Orca does not refresh it when members change in the app; run show for the current list."
const GROUP_SELECTOR_NOTE =
  '--group takes folder:<id> (the --worktree value orca worktree ps prints for the folder row), active or current from a terminal in the context folder, or a path:/name: selector that matches the folder workspace.'

export const WORKSPACE_GROUP_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['workspace', 'group', 'create'],
    repeatableFlags: ['repo'],
    summary: 'Create a context folder workspace with a new worktree from each repo nested under it',
    usage:
      'orca workspace group create --name <name> --repo <selector> [--repo <selector>...] [--context-folder <dir>] [--project-group <id-or-name>] [--branch <name>] [--base-branch <ref>] [--setup run|skip|inherit] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'name',
      'repo',
      'context-folder',
      'project-group',
      'branch',
      'base-branch',
      'setup'
    ],
    notes: [
      GROUP_NOTE,
      "--context-folder must be an existing directory; it holds the task's notes and is where an agent for the whole task runs. It defaults to the project group's own folder, when it has one.",
      `Without --project-group the group is filed under a manual project group named "Tasks", which is created the first time.`,
      'Each --repo gets its own worktree named --name, created one at a time. --branch and --base-branch apply to every repo.',
      'A repo that fails is reported and the rest are kept: nothing is rolled back, and the command exits 1. Retry it with orca workspace group add --group folder:<id> --repo <selector>.',
      MANIFEST_NOTE
    ],
    examples: [
      'orca workspace group create --name checkout-v2 --context-folder ~/tasks/checkout-v2 --repo name:api --repo name:web --json',
      'orca workspace group create --name checkout-v2 --project-group Payments --repo name:api --branch checkout-v2 --json'
    ]
  },
  {
    path: ['workspace', 'group', 'add'],
    repeatableFlags: ['repo'],
    summary: 'Add members to a workspace group: new worktrees with --repo, or an existing one',
    usage:
      'orca workspace group add --group <selector> (--repo <selector> [--repo <selector>...] [--name <name>] [--branch <name>] [--base-branch <ref>] [--setup run|skip|inherit] | --worktree <selector>) [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'group',
      'repo',
      'worktree',
      'name',
      'branch',
      'base-branch',
      'setup'
    ],
    notes: [
      GROUP_SELECTOR_NOTE,
      "--repo creates a new worktree in each repo, named --name (default: the group's name). --worktree attaches an existing worktree; a worktree has one parent, so this moves it from any parent it had.",
      'A member that fails is reported, the rest are kept, and the command exits 1.',
      MANIFEST_NOTE
    ],
    examples: [
      'orca workspace group add --group folder:<folderId> --repo name:docs --json',
      'orca workspace group add --group folder:<folderId> --worktree path:/work/api-hotfix --json'
    ]
  },
  {
    path: ['workspace', 'group', 'remove'],
    summary: 'Take a worktree out of a workspace group without deleting it',
    usage: 'orca workspace group remove --group <selector> --worktree <selector> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'group', 'worktree'],
    notes: [
      GROUP_SELECTOR_NOTE,
      'Only the nesting is removed: the worktree, its branch and its files stay. Delete it with orca worktree rm.',
      MANIFEST_NOTE
    ],
    examples: [
      'orca workspace group remove --group folder:<folderId> --worktree id:<worktreeId> --json'
    ]
  },
  {
    path: ['workspace', 'group', 'show'],
    summary: "Show a workspace group's context folder and each member's repo, branch, path and PR",
    usage: 'orca workspace group show --group <selector> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'group'],
    notes: [GROUP_SELECTOR_NOTE, 'Reads only; the manifest file is not rewritten.'],
    examples: [
      'orca workspace group show --group folder:<folderId> --json',
      'orca workspace group show --group current --json'
    ]
  }
]
