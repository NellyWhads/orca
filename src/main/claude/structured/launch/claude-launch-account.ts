import type { ClaudeAccountRecipe } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-acquired-account'
import type { AgentAccountChoice } from '../../../../shared/agent-accounts/agent-account-choice'
import type { ClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-router'
import { applyClaudeEnvPatch } from '../../../claude-accounts/runtime-auth/environment'
import { claudeConfigDirEnvPatch } from './claude-config-dir-pin'
import { resolveStructuredClaudeAccountHomePath } from '../../../runtime/agent-session/environment/structured-agent-account-home'

/** The session's founding home and, when it chose one, the account every launch runs on. */
export type ClaudeLaunchAccount = { recordHome: string; choice?: AgentAccountChoice }

/** A launch runs under the session's own account when it chose one, else the current selection;
 *  the receipt records what it used. */
export async function prepareClaudeLaunchAccount(
  router: ClaudeProfileRouter | undefined,
  env: Record<string, string>,
  { recordHome, choice }: ClaudeLaunchAccount
): Promise<ClaudeAccountRecipe> {
  if (!router) {
    return { route: 'system', home: recordHome, configDir: env.CLAUDE_CONFIG_DIR ?? null }
  }
  const preparation = await router.prepareLaunch(choice)
  const home =
    preparation.provenance === 'system'
      ? await resolveStructuredClaudeAccountHomePath({
          launchEnv: env,
          wslDistro: null,
          getClaudeConfigDirectory: () => router.systemDefaultHome()
        })
      : preparation.configDir
  applyClaudeEnvPatch(env, preparation.envPatch)
  return preparation.provenance.startsWith('profile:')
    ? { route: 'managed', accountId: preparation.provenance.slice('profile:'.length), home }
    : { route: 'system', home, configDir: env.CLAUDE_CONFIG_DIR ?? null }
}

/** Pins the account a launch would run under now, without preparing its folder: managed settings
 *  can refuse flags per account, so flag checks must ask as that account. */
export async function withClaudeLaunchAccountPin(
  router: ClaudeProfileRouter | undefined,
  env: Record<string, string>,
  { recordHome, choice }: ClaudeLaunchAccount
): Promise<Record<string, string>> {
  const chosen = router && choice ? chosenAccountIdentityHome(router, choice) : null
  const home = chosen
    ? chosen
    : router
      ? await resolveStructuredClaudeAccountHomePath({
          launchEnv: env,
          wslDistro: null,
          purpose: 'identity',
          getClaudeConfigDirectory: () => router.systemDefaultHome()
        })
      : recordHome
  return { ...env, ...claudeConfigDirEnvPatch(home, { env }) }
}

/** Null when the chosen account is gone; the launch's own preparation refuses it. */
function chosenAccountIdentityHome(
  router: ClaudeProfileRouter,
  choice: AgentAccountChoice
): string | null {
  try {
    return router.routedHome('identity', choice) ?? router.systemDefaultHome()
  } catch {
    return null
  }
}
