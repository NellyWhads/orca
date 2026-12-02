import { join } from 'node:path'
import type { AcpLaunchSpec } from '../acp/launch/acp-launch-contract'
import { CURSOR_ACP_DIALECT } from '../acp/acp-dialects/cursor-dialect'
import { readCursorModelCatalog } from '../acp/acp-dialects/cursor-model-catalog'
import { directoryAccountBinding } from '../acp/launch/acp-account-binding'
import { cursorMinimumVersion } from '../acp/launch/acp-minimum-versions'
import { deliverCursorInstructions } from '../acp/launch/acp-instructions'
import { agentSessionSetupFor } from '../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'
import {
  resumeInvocationFromOptions,
  type StructuredAgentSessionHistory
} from '../native-chat/conversation-adoption/structured-agent-cli-conversations'
import { resolveStructuredEnvAccountHomePath } from '../runtime/agent-session/environment/structured-agent-account-home'
import { CURSOR_TRANSCRIPT_IMPORT } from './cursor-transcript-import'
import { copyCursorChatToTerminal } from './cursor-conversation-store'

// `--resume <id>` opens a terminal chat; a chat's own reaches the terminal only as a copy.
const CURSOR_SESSION_HISTORY: StructuredAgentSessionHistory = {
  rowAgents: ['cursor'],
  rowSessionId: (link) => link.handle.nativeId,
  parseResumeArgs: (args) =>
    resumeInvocationFromOptions(args, { targetless: ['--continue'], markers: ['--resume'] })
}

// The config folder holds Cursor's allowlist and sessions; its login lives elsewhere per platform.
function cursorConfigDirectory(homePath: string, env: NodeJS.ProcessEnv): string {
  const xdg = env.XDG_CONFIG_HOME?.trim()
  return xdg ? join(xdg, 'cursor') : join(homePath, '.cursor')
}

export function cursorLaunchConfigDirectory(env: Readonly<Record<string, string>>): string {
  return resolveStructuredEnvAccountHomePath({
    launchEnv: env,
    variable: 'CURSOR_CONFIG_DIR',
    defaultPath: (homePath) => cursorConfigDirectory(homePath, env)
  })
}

export const CURSOR_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'cursor',
  command: 'cursor-agent',
  // No bypass flag; full access approves permission requests individually.
  args: () => ['--disable-auto-update', 'acp'],
  env: {},
  dialect: CURSOR_ACP_DIALECT,
  loginCommand: agentSessionSetupFor('cursor')?.loginCommand ?? [],
  // No authMethod: `authenticate` while signed out opens a browser and waits.
  account: directoryAccountBinding('CURSOR_CONFIG_DIR', cursorConfigDirectory),
  // The install script's default prefix.
  installDirectories: ({ homePath }) => [join(homePath, '.local', 'bin')],
  minimumVersions: cursorMinimumVersion,
  modelDiscovery: {
    kind: 'initialize',
    read: (_initialized, connection) => readCursorModelCatalog(connection),
    // Each model's listed defaults are its own, not the model a new session starts on.
    listingNamesConfiguredModel: false
  },
  // The opening rule is removed right after session open rather than left in the workspace.
  instructions: deliverCursorInstructions,
  transcriptImport: CURSOR_TRANSCRIPT_IMPORT,
  copyConversationForCli: ({ providerSessionId, cwd, env }) =>
    copyCursorChatToTerminal({
      configDir: cursorLaunchConfigDirectory(env),
      sessionId: providerSessionId,
      cwd
    }),
  sessionHistory: CURSOR_SESSION_HISTORY,
  // No session/close or delete: a naming task's session would stay in the user's Cursor history.
  keepsEverySession: true
}
