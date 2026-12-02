// FORK-ONLY (NellyWhads/orca fork-main), never upstream.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { orcaHomeStateDirName } from '../../shared/fork-identity/nellywhads-orca-identity'

/** This build's `~/.orca`: `~/.orca-nellywhads`, or `~/.orca` under upstream's unit tests. */
export const orcaHomeStateDir = (): string => join(homedir(), orcaHomeStateDirName())
