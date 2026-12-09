import {
    mkdirSync,
    mkdtempSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it, spyOn } from 'bun:test'

import { nodeBin } from './node-bin.ts'

import { main } from '../build/cli.ts'

/* Every bin the `ui-kit` command spawns is found by walking up from the app. */

const dirs: string[] = []

function workspace(): { root: string; app: string } {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'ui-kit-node-bin-')))
    dirs.push(root)
    const app = join(root, 'packages', 'website')
    mkdirSync(app, { recursive: true })
    return { root, app }
}

function writeBin({
    root,
    name,
    body = '#!/bin/sh\nexit 0\n',
    mode = 0o755,
}: {
    root: string
    name: string
    body?: string
    mode?: number
}): string {
    const dir = join(root, 'node_modules', '.bin')
    mkdirSync(dir, { recursive: true })
    const bin = join(dir, name)
    writeFileSync(bin, body, { mode })
    return bin
}

afterEach(() => {
    for (const dir of dirs.splice(0)) {
        rmSync(dir, { recursive: true, force: true })
    }
})

describe('nodeBin', () => {
    for (const name of ['vite', 'wrangler']) {
        it(`finds a ${name} hoisted to the workspace root`, () => {
            const { root, app } = workspace()
            const hoisted = writeBin({ root, name })
            expect(nodeBin({ appDir: app, name })).toBe(hoisted)
        })

        it(`prefers the app's own ${name} over the workspace root's`, () => {
            const { root, app } = workspace()
            writeBin({ root, name })
            const local = writeBin({ root: app, name })
            expect(nodeBin({ appDir: app, name })).toBe(local)
        })
    }

    it('names the bin and where it looked when there is none', () => {
        const { app } = workspace()
        expect(() => nodeBin({ appDir: app, name: 'vite' })).toThrow(
            `vite not found: no node_modules/.bin/vite at or above "${app}".`
        )
    })
})

describe('ui-kit prerender spawns vite', () => {
    const inApp = async (app: string, run: () => Promise<number>) => {
        const before = process.cwd()
        process.chdir(app)
        try {
            return await run()
        } finally {
            process.chdir(before)
        }
    }

    it('runs the vite hoisted to the workspace root', async () => {
        const { root, app } = workspace()
        const log = join(root, 'vite.log')
        writeBin({
            root,
            name: 'vite',
            body: `#!/bin/sh\nprintf '%s\\n' "$*" > "${log}"\nexit 3\n`,
        })
        const code = await inApp(app, () => main(['prerender']))
        // The fake vite's own exit code comes back: it ran, from the root.
        expect(code).toBe(3)
        expect(await Bun.file(log).text()).toBe('build\n')
    })

    it('prints why, and the path it tried, when vite cannot run', async () => {
        const { root, app } = workspace()
        const bin = writeBin({ root, name: 'vite', mode: 0o644 })
        const errors = spyOn(console, 'error').mockImplementation(() => {})
        try {
            const code = await inApp(app, () => main(['prerender']))
            expect(code).toBe(1)
            const printed = errors.mock.calls.flat().join('\n')
            expect(printed).toContain(bin)
            expect(printed).toContain('EACCES')
        } finally {
            errors.mockRestore()
        }
    })

    it('prints where it looked when there is no vite at all', async () => {
        const { app } = workspace()
        const errors = spyOn(console, 'error').mockImplementation(() => {})
        try {
            const code = await inApp(app, () => main(['prerender']))
            expect(code).toBe(1)
            expect(errors.mock.calls.flat().join('\n')).toContain(
                `vite not found: no node_modules/.bin/vite at or above "${app}".`
            )
        } finally {
            errors.mockRestore()
        }
    })
})
