import {
  CLAUDE_ACCOUNT_REMOVED_MESSAGE,
  CLAUDE_ACCOUNT_REQUEST_UNREADABLE_MESSAGE,
  CLAUDE_PROFILE_MISSING_MESSAGE,
  CLAUDE_PROFILE_SETUP_FAILED_MESSAGE
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import '../../../native-chat/agent-session-wire/providers/structured-agent-session-adapter'
import { AgentSessionPreSpawnError } from '../../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-errors'

export function claudeProfileMissing(): AgentSessionPreSpawnError {
  return new AgentSessionPreSpawnError(new Error(CLAUDE_PROFILE_MISSING_MESSAGE), {
    reason: 'claudeAccountFolderMissing'
  })
}

export function claudeProfileSetupFailed(): AgentSessionPreSpawnError {
  return new AgentSessionPreSpawnError(new Error(CLAUDE_PROFILE_SETUP_FAILED_MESSAGE), {
    reason: 'claudeAccountSetupFailed'
  })
}

/** The account a session chose is no longer saved; it never falls back to the selection. */
export function claudeAccountRemoved(): AgentSessionPreSpawnError {
  return new AgentSessionPreSpawnError(new Error(CLAUDE_ACCOUNT_REMOVED_MESSAGE), {
    reason: 'claudeAccountFolderMissing'
  })
}

/** A project's default account is no longer saved; its new sessions never run the selection. */
export function claudeDefaultAccountRemoved(message: string): AgentSessionPreSpawnError {
  return new AgentSessionPreSpawnError(new Error(message), {
    reason: 'claudeAccountFolderMissing'
  })
}

/** A spawn asked for an account this build cannot read; running the selection would be a guess. */
export function claudeAccountRequestUnreadable(): AgentSessionPreSpawnError {
  return new AgentSessionPreSpawnError(new Error(CLAUDE_ACCOUNT_REQUEST_UNREADABLE_MESSAGE), {
    reason: 'claudeAccountFolderMissing'
  })
}
