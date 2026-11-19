import type { AiVaultSubagentListResult } from '../../../shared/ai-vault/contracts/ai-vault-types'
import { listClaudeSubagentSessions } from '../scanners/claude/session-scanner-claude-subagents'
import { parseOpenClaudeSessionFile } from '../scanners/openclaude/session-scanner-openclaude-parser'
import { listOmpSubagentSessions } from '../scanners/omp/session-scanner-omp-subagent-listing'
import type { AiVaultServiceSubagentRequest } from './session-scanner-service-protocol'

export function listLocalAiVaultSubagentSessions(
  request: AiVaultServiceSubagentRequest
): Promise<AiVaultSubagentListResult> {
  if (request.agent === 'openclaude') {
    return listClaudeSubagentSessions({
      parentFilePath: request.parentFilePath,
      agent: 'openclaude',
      parse: parseOpenClaudeSessionFile
    })
  }
  return request.agent === 'claude'
    ? listClaudeSubagentSessions({ parentFilePath: request.parentFilePath })
    : listOmpSubagentSessions({ parentFilePath: request.parentFilePath })
}
