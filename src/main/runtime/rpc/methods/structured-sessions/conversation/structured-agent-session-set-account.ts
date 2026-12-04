import { SetAccountParams } from '../../../../../../shared/rpc-contract/structured-agent-session/set-account-params'
import { agentSessionRefusalError } from '../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { defineMethod, notShared } from '../../../core'
import { setAgentSessionAccountChoice } from '../../../../agent-session/records/agent-session-account-choice'
import { requireInstalledStructuredHost } from '../creation/structured-agent-session-gate'
import { structuredCreateAccountChoice } from '../creation/structured-agent-session-create-account'

export const STRUCTURED_AGENT_SESSION_SET_ACCOUNT_METHODS = [
  defineMethod({
    name: 'agentSession.setAccount',
    // Only the chat's owner picks the account it bills; a teammate in a shared Home can't.
    ...notShared('workspace'),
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
      await setAgentSessionAccountChoice(host.deps.store, params.sessionId, choice)
      host.reads.publishStatus(params.sessionId)
      return { ok: true as const }
    }
  })
]
