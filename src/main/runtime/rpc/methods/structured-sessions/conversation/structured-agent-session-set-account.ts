import { SetAccountParams } from '../../../../../../shared/rpc-contract/structured-agent-session/set-account-params'
import { agentSessionRefusalError } from '../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { defineMethod } from '../../../core'
import { requireInstalledStructuredHost } from '../creation/structured-agent-session-gate'
import { structuredCreateAccountChoice } from '../creation/structured-agent-session-create-account'

export const STRUCTURED_AGENT_SESSION_SET_ACCOUNT_METHODS = [
  defineMethod({
    name: 'agentSession.setAccount',
    permission: 'workspace',
    params: SetAccountParams,
    handler: async (params, ctx) => {
      const host = await requireInstalledStructuredHost(ctx, params.sessionId)
      const record = host.deps.store.getRecord(params.sessionId)
      if (!record || record.location.wslDistro !== null) {
        throw agentSessionRefusalError('agent_session_operation_invalid', {
          reason: 'requestMalformed'
        })
      }
      const choice =
        params.accountId === null
          ? null
          : (structuredCreateAccountChoice(record.provider, params.accountId) ?? null)
      // The running agent keeps its account until its next message, which relaunches it here.
      await host.deps.store.setAccountChoice(params.sessionId, choice)
      host.reads.publishStatus(params.sessionId)
      return { ok: true as const }
    }
  })
]
