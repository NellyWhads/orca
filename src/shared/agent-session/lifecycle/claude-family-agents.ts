/** Agents whose structured chats run Claude Code's stream-json through Orca's Claude adapter, so
 *  they share its transcripts, journal facts, rewind and fork. Accounts and sign-in stay Claude's. */
export const CLAUDE_FAMILY_AGENTS = ['claude', 'openclaude'] as const

export type ClaudeFamilyAgent = (typeof CLAUDE_FAMILY_AGENTS)[number]

export function isClaudeFamilyAgent(agent: string | null | undefined): agent is ClaudeFamilyAgent {
  return CLAUDE_FAMILY_AGENTS.some((member) => member === agent)
}
