import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { expect, it } from 'vitest'

// F-Orca runs beside the official Orca, so new code must take these names from f-orca-identity.ts.
const OFFICIAL_NAMES = [
  /\.orca-remote/,
  /['"`/}]\.orca(?=['"`/\\])/,
  /\borca-serve(?=[-.'"`$])/,
  /\/tmp\/\.?orca-/,
  /tmpdir\(\), ['"`]\.?orca-[\w-]*\w['"`]/,
  /(?:Application Support|\.config|AppData)[^\n]{0,30}['"/][Oo]rca['"/`]/,
  /\/usr\/(?:local\/)?bin\/orca/,
  /\/opt\/[Oo]rca/,
  // The port devices paired with the official Orca call.
  /^(?!.*isForkIdentityActive).*\b6_?768\b/
]

// Folders inside a repository, bot home, plugin or task folder. They belong to the user's content.
const INSIDE_USER_CONTENT = [
  'src/cli/plugins/authoring/plugin-authoring.ts',
  'src/cli/plugins/authoring/plugin-test-runner.ts',
  'src/cli/plugins/authoring/plugin-type-files.ts',
  'src/cli/plugins/view/plugin-shot-default-dir.ts',
  'src/cli/plugins/view/plugin-shot-scenario.ts',
  'src/cli/specs/plugin.ts',
  'src/main/bots/bot-skill-copy-manifest.ts',
  'src/main/bots/bot-tools-path.ts',
  'src/main/git/worktrees/checkout/branch-switch.ts',
  'src/main/ipc/hooks/register-worktree-hook-file-handlers.ts',
  'src/main/mcp-servers/agent-files/mcp-agent-file-sync.ts',
  'src/main/plugins/artifacts/plugin-content-hash.ts',
  'src/main/runtime/browser/downloads/browser-client-download-transfers.ts',
  'src/main/runtime/files/task-folder-linked-document.ts',
  'src/main/runtime/repositories/runtime-repository-issue-command.ts',
  'src/main/runtime/rpc/methods/mcp-servers.ts',
  'src/main/runtime/workspaces/source-control/nested-git-root-discovery.ts',
  'src/main/runtime/workspaces/task-folder/link-loose-files.ts',
  'src/main/runtime/workspaces/task-folder/task-folder-symlink.ts',
  'src/main/workspace-hooks/folder-setup-runner-files.ts',
  'src/main/workspace-hooks/issue-command-file.ts',
  'src/renderer/src/components/settings/repository/hooks/repository-git-hooks-search-entries.ts',
  'src/renderer/src/lib/editor/markdown/documents/markdown-document-templates.ts',
  'src/shared/file-import/drop-staging-ignore.ts'
]

// Hook scripts for WSL guests and Windows, which F-Orca has no build for.
const WINDOWS_ONLY_HOOK_FILES = [
  'src/main/antigravity/remote-hook-install.ts',
  'src/main/antigravity/tui-state-settings.ts',
  'src/main/claude/hook-service.ts',
  'src/main/claude/hooks/hook-settings.ts',
  'src/main/codex/hooks/installation/codex-hook-remote-install.ts',
  'src/main/codex/hooks/installation/codex-wsl-hook-install-plan.ts',
  'src/main/codex/trust/hooks/codex-hook-trust-cleanup.ts',
  'src/main/command-code/command-code-managed-script.ts',
  'src/main/command-code/hook-service.ts',
  'src/main/copilot/copilot-remote-hook-install.ts',
  'src/main/cursor/hook-service.ts',
  'src/main/devin/hook-service.ts',
  'src/main/droid/hook-service.ts',
  'src/main/dsh/hook-service.ts',
  'src/main/dsh/hook-settings.ts',
  'src/main/gemini/hook-service.ts',
  'src/main/grok/grok-hook-remote-install.ts',
  'src/main/jcode/hook-service.ts',
  'src/main/kimi/hook-service.ts',
  'src/main/kiro/hook-service.ts',
  'src/main/muse/hook-service.ts',
  'src/main/muse/hook-settings.ts',
  'src/main/zcode/hook-service.ts',
  'src/shared/agent-hook-listener/configuration/orca-root-trace-read.ts'
]

const REVIEWED = new Set([
  ...INSIDE_USER_CONTENT,
  ...WINDOWS_ONLY_HOOK_FILES,
  // The names themselves.
  'src/shared/fork-identity/f-orca-identity.ts',
  // Passed through separateOrcaName, or behind isForkIdentityActive.
  'src/main/cli/installation/cli-command-inspection.ts',
  'src/main/cli/launchers/linux-bare-orca-dispatcher.ts',
  'src/main/orcad/browser-providers/orcad-browser-provider.ts',
  'src/shared/remote-runtime/serve-supervisor/serve-bundle-coordination.ts',
  // Looks for the official Orca's hooks, and never changes them.
  'src/main/fork-identity/official-agent-hooks.ts',
  'src/main/fork-identity/shared-agent-file.ts',
  // Recognizes only: the official default profile, whose settings live in ~/.orca; F-Orca's never match.
  'src/main/settings-file/settings-file-path.ts',
  'src/main/uninstall/orca-install-identity.ts',
  'src/main/codex/history/shared-store/codex-account-history-fastpath.ts',
  'src/main/pty/history/worktree-history-file-path.ts',
  // One-off names with a random part, or a file whose bytes are the same in both apps.
  'src/main/native-chat/checkpoints/git-checkpoint-wsl-capture.ts',
  'src/main/text-generation/prompts/source-control-prompt-files.ts',
  'src/main/emulator/serve-sim-execution.ts',
  'src/shared/agent-launch/startup/claude-agent-teams-tmux-compat.ts',
  // A process title, not a path.
  'src/cli/runtime/serve/startup/serve-pid1-init-reaper.ts',
  // Interface text; withOwnStatePaths points it at F-Orca's folder.
  'src/cli/specs/bot-chats-close.ts',
  'src/cli/specs/bot.ts',
  'src/main/ssh/host-server/ssh-host-unserved-status.ts',
  'src/renderer/src/components/bots/BotWslSetupCard.tsx',
  'src/renderer/src/components/bots/bot-presentation.ts',
  'src/renderer/src/components/settings/runtime-environments/managed-servers/managed-server-copy.ts',
  'src/renderer/src/components/settings/shortcuts/ShortcutsPane.tsx',
  'src/renderer/src/ssh/ssh-host-fixable-unavailable-copy.ts'
])

const ROOT = join(import.meta.dirname, '../../..')
const NOT_SHIPPED =
  /\.test\.|fixture|\/testing\/|test-support|test-harness|-eval\/|\/skills\/bundled/
const COMMENT = /^\s*(?:\/\/|\*|\/\*)/

function namesOfficialPath(path: string): boolean {
  return readFileSync(join(ROOT, path), 'utf8')
    .split('\n')
    .some((line) => !COMMENT.test(line) && OFFICIAL_NAMES.some((name) => name.test(line)))
}

it('no shipped source names an official Orca path without a reviewed reason', () => {
  const found = readdirSync(join(ROOT, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:ts|tsx|cjs|mjs|js)$/.test(entry.name))
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((path) => !NOT_SHIPPED.test(path) && namesOfficialPath(path))
  expect(found.filter((path) => !REVIEWED.has(path))).toEqual([])
  // A reviewed file that no longer names one must leave the list, so it cannot hide a new use.
  expect([...REVIEWED].filter((path) => !found.includes(path))).toEqual([])
})
