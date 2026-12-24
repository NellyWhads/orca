import type { ClaudeCommandOutputLocator } from '../background-tasks/command-output/claude-command-output-locator'
import type { ClaudeFamilyProfile } from './claude-family-profile'

/** Adapter deps for live command output and other Claude-family CLIs. */
export type ClaudeFamilyAdapterDeps = {
  /** The CLI this adapter drives; absent drives Claude. */
  profile?: ClaudeFamilyProfile
  /** The set of background tasks with readable output changed; the host republishes only the roster. */
  onBackgroundTasksChanged?: (sessionId: string) => void
}

/** Session state for live command output and other Claude-family CLIs. */
export type ClaudeFamilySessionFields = {
  /** Where this child streams shell output, for the live command views. */
  commandOutput: ClaudeCommandOutputLocator
  /** The models initialize named, kept when the profile lists them instead of Claude's aliases. */
  initializeModels?: readonly unknown[] | null
}
