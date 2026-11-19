import { homedir } from 'node:os'
import { join } from 'node:path'
import { getClaudeProfileRouter } from '../claude-accounts/profiles/routing/claude-profile-installed-router'
import { resolveSessionFilePath } from '../native-chat/session-file-resolver'
import {
  directoryTranscriptImport,
  resumeInvocationFromOptions,
  type StructuredAgentResumeInvocation,
  type StructuredAgentCliConversations,
  type StructuredAgentSessionHistory
} from '../native-chat/conversation-adoption/structured-agent-cli-conversations'

/** A Claude-format CLI's conversations: `projects` transcripts under each of its config homes. */
export function claudeFamilyCliConversations(cli: {
  agent: 'claude' | 'openclaude'
  /** Config homes beyond the selected one, most likely first. */
  otherHomes: () => readonly string[]
}): StructuredAgentCliConversations {
  const sessionHistory: StructuredAgentSessionHistory = {
    rowAgents: [cli.agent],
    rowSessionId: (link) => link.handle.nativeId,
    parseResumeArgs: parseClaudeResumeArgs
  }
  return {
    transcriptImport: directoryTranscriptImport({
      conversationStore: ({ accountHomePath }) => join(accountHomePath, 'projects'),
      accountHomeCandidates: ({ selectedAccountHomePath }) => [
        selectedAccountHomePath,
        ...cli.otherHomes()
      ],
      findTranscript: ({ providerSessionId, store, workspaceCwd, strictErrors }) =>
        resolveSessionFilePath(cli.agent, providerSessionId, {
          claudeProjectsDir: store,
          cwd: workspaceCwd,
          strictErrors
        })
    }),
    sessionHistory
  }
}

export const CLAUDE_CLI_CONVERSATIONS: StructuredAgentCliConversations =
  claudeFamilyCliConversations({
    agent: 'claude',
    otherHomes: () => [
      join(homedir(), '.claude'),
      ...(getClaudeProfileRouter()?.accountHomes() ?? [])
    ]
  })

export function parseClaudeResumeArgs(
  args: readonly string[]
): StructuredAgentResumeInvocation | null {
  // Flags and session IDs compare without case, including -C.
  const folded = args.map((token) => token.toLowerCase())
  // --continue/-c take no ID; a following token is a prompt.
  return isClaudeForkInvocation(folded)
    ? null
    : resumeInvocationFromOptions(folded, {
        targetless: ['--continue', '-c'],
        markers: ['--resume', '-r']
      })
}

/** Forks avoid a second writer unless --session-id explicitly chooses the output conversation. */
function isClaudeForkInvocation(args: readonly string[]): boolean {
  const terminatorIndex = args.indexOf('--')
  const options = terminatorIndex === -1 ? args : args.slice(0, terminatorIndex)
  return (
    options.includes('--fork-session') &&
    !options.some((token) => token === '--session-id' || token.startsWith('--session-id='))
  )
}
