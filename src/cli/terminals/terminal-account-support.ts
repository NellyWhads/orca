import { readReachableCliStatus } from '../runtime/status/reachable-cli-status'
import { RuntimeClientError } from '../runtime/connection/types'
import type { RuntimeClient } from '../runtime/client'
import { TERMINAL_CREATE_ACCOUNT_RUNTIME_CAPABILITY } from '../../shared/terminal/runtime-policy/terminal-runtime-capabilities'

/** An older host drops `account` and runs `claude` on its selection, so refuse rather than create. */
export async function requireTerminalAccountSupport(
  client: Pick<RuntimeClient, 'getCliStatus' | 'isRemote' | 'userDataPath'>
): Promise<string | null | undefined> {
  const status = await readReachableCliStatus(client)
  if (!status.result.runtime.reachable) {
    throw new RuntimeClientError(
      'runtime_unavailable',
      'Orca could not verify --account support on the execution host, so no terminal was created. Wait for the execution host to become reachable and retry.'
    )
  }
  if (
    status.result.runtime.capabilities?.includes(TERMINAL_CREATE_ACCOUNT_RUNTIME_CAPABILITY) !==
    true
  ) {
    throw new RuntimeClientError(
      'incompatible_runtime',
      'This Orca host does not support --account, and would run claude on its selected account instead. No terminal was created; update Orca on the execution host.'
    )
  }
  return status.result.runtime.runtimeId
}
