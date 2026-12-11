import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { packageLinuxFormats } from './package-linux-formats.mjs'

const roots = []

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('packageLinuxFormats', () => {
  // FORK-ONLY: F-Orca has no update feed, so electron-builder never rewrites the marker itself.
  it('gives each root package its own package-type marker before electron-builder runs', async () => {
    const root = mkdtempSync(join(tmpdir(), 'orca-linux-formats-'))
    roots.push(root)
    const preparedDirectory = join(root, 'linux-unpacked')
    mkdirSync(join(preparedDirectory, 'resources'), { recursive: true })
    writeFileSync(join(preparedDirectory, 'resources/package-type'), 'AppImage')
    const markers = {}

    await packageLinuxFormats({
      preparedDirectory,
      outputDirectory: join(root, 'dist'),
      prepareAppImageTools: async () => ({}),
      runBuilder: async (args) => {
        const format = args[args.indexOf('--linux') + 1]
        const appDirectory = args[args.indexOf('--prepackaged') + 1]
        const output = args[args.indexOf('--config.directories.output') + 1]
        markers[format] = readFileSync(join(appDirectory, 'resources/package-type'), 'utf8')
        mkdirSync(output, { recursive: true })
        writeFileSync(join(output, `f-orca.${format}`), 'package')
      }
    })

    expect(markers).toEqual({ AppImage: 'AppImage', deb: 'deb', rpm: 'rpm' })
    // The shared tree keeps its AppImage marker for the AppImage and the smoke checks.
    expect(readFileSync(join(preparedDirectory, 'resources/package-type'), 'utf8')).toBe('AppImage')
  })
})
