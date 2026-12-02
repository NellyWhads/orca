import { waitForPromiseWithSignal } from '../../../shared/concurrency/abort-signal-reason'

/** Copies a chat's conversation where the agent's terminal CLI resumes it, for an agent whose
 *  `session/fork` copy the CLI cannot open; returns the copy's id. */
export type CopyConversationForCli = (input: {
  providerSessionId: string
  cwd: string
  env: Readonly<Record<string, string>>
}) => Promise<string>

/** The agent's own store is laid out in a way Orca does not know; its message reaches the user. */
export class AgentCliStoreLayoutError extends Error {}

/** The CLI-store copy, or null when the agent copies through `session/fork`. */
export async function copyConversationWithCli(
  spec: { copyConversationForCli?: CopyConversationForCli },
  { providerSessionId }: { providerSessionId: string },
  launch: { cwd: string; env: Readonly<Record<string, string>> },
  signal: AbortSignal
): Promise<{ sessionId: string } | null> {
  if (!spec.copyConversationForCli) {
    return null
  }
  const copy = spec.copyConversationForCli({ providerSessionId, cwd: launch.cwd, env: launch.env })
  const copyId = await waitForPromiseWithSignal(copy, signal)
  if (copyId === providerSessionId) {
    throw new Error('The agent returned the original conversation instead of a copy.')
  }
  return { sessionId: copyId }
}
