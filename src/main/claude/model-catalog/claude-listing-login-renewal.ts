import { AgentModelCatalogListingStoppedError } from '../../native-chat/agent-model-catalog/agent-model-catalog-failures'
import { claudeLoginRenewalDue } from '../../claude-accounts/runtime-auth/claude-login-renewal-due'
import { claudeFamilyProfileOf, type ClaudeFamilyDeps } from '../structured/claude-family-profile'

// Keep the saved list instead: a listing renewing the login can exit before saving it.
export async function skipWhileLoginRenewalDue(
  deps: ClaudeFamilyDeps,
  env: NodeJS.ProcessEnv,
  signal?: AbortSignal
): Promise<void> {
  // Only Claude's own login renews; another Claude-family CLI signs in its own way.
  const claude = claudeFamilyProfileOf(deps).agent === 'claude'
  if (claude && (await claudeLoginRenewalDue(env, undefined, signal))) {
    throw new AgentModelCatalogListingStoppedError('Claude login renewal is due')
  }
}
