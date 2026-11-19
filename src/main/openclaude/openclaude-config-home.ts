import { homedir } from 'node:os'
import { join } from 'node:path'
import { resolveAbsoluteDirOverride } from '../../shared/file-access/absolute-dir-override'

export const OPENCLAUDE_CONFIG_DIR_ENV = 'OPENCLAUDE_CONFIG_DIR'

/** OpenClaude reads only OPENCLAUDE_CONFIG_DIR or ~/.openclaude, never Claude's config home. */
export function openClaudeConfigHome(env: NodeJS.ProcessEnv = process.env): string {
  return resolveAbsoluteDirOverride(env[OPENCLAUDE_CONFIG_DIR_ENV], openClaudeDefaultConfigHome())
}

export function openClaudeDefaultConfigHome(): string {
  return join(homedir(), '.openclaude')
}
