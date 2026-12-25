import { execFileSync } from 'node:child_process'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'

const REPO = join(import.meta.dirname, '../../../..')
const OFFICIAL = join(REPO, 'resources/linux/packaging')
const FORK = join(REPO, 'config/fork-identity')
let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true }))

// The package scripts hardcode /opt and /usr/bin; run them relocated into a temp root.
function run(script, ...args) {
  const path = join(root, 'script.sh')
  writeFileSync(
    path,
    readFileSync(script, 'utf8')
      .replaceAll('/opt', `${root}/opt`)
      .replaceAll('/usr/bin', `${root}/usr/bin`)
  )
  execFileSync('bash', [path, ...args])
}

it.skipIf(process.platform === 'win32')(
  'installs and removes beside the official package without touching it',
  () => {
    root = mkdtempSync(join(tmpdir(), 'f-orca-packages-'))
    mkdirSync(join(root, 'usr/bin'), { recursive: true })
    for (const app of ['Orca', 'F-Orca']) {
      mkdirSync(join(root, 'opt', app, 'resources/bin'), { recursive: true })
      writeFileSync(join(root, 'opt', app, 'resources/bin/orca-ide'), '#!/bin/sh\n', {
        mode: 0o755
      })
      execFileSync('chmod', ['777', join(root, 'opt', app, 'resources')])
    }
    const ours = join(root, 'usr/bin/f-orca')
    const official = join(root, 'usr/bin/orca-ide')
    const mode = (app) => lstatSync(join(root, 'opt', app, 'resources')).mode & 0o777

    run(join(FORK, 'linux-after-install.sh'))
    expect(readlinkSync(ours)).toBe(join(root, 'opt/F-Orca/resources/bin/orca-ide'))
    expect(mode('F-Orca')).toBe(0o755)
    expect(existsSync(official)).toBe(false)
    expect(mode('Orca')).toBe(0o777)

    run(join(OFFICIAL, 'after-install.sh'))
    run(join(FORK, 'linux-after-remove.sh'), 'remove')
    expect(existsSync(ours)).toBe(false)
    expect(readlinkSync(official)).toBe(join(root, 'opt/Orca/resources/bin/orca-ide'))

    run(join(FORK, 'linux-after-install.sh'))
    run(join(OFFICIAL, 'after-remove.sh'), 'remove')
    expect(existsSync(official)).toBe(false)
    expect(existsSync(ours)).toBe(true)
  }
)
