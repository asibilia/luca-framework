/**
 * Copies the latest submitted feedback out of the local R2 (what `vite dev`
 * or a `ui-kit preview` run wrote) into this package's
 * `feedback/latest.json` (gitignored), for reading after a submit.
 *
 * Run: `bun run feedback:pull` (from packages/ui-kit/examples/demo).
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

import { writeLocalConfig } from '@alecsibilia/ui-kit/vite'
import { getPlatformProxy } from 'wrangler'

import { resources } from '../src/resources.ts'

const APP_DIR = resolve(import.meta.dir, '..')
const LATEST_KEY = 'feedback/latest.json'

const local = writeLocalConfig({ appDir: APP_DIR, resources })
const { env, dispose } = await getPlatformProxy({
    configPath: local.platformPath,
    persist: { path: `${local.stateDir}/v3` },
})
try {
    // Local R2 through the platform proxy (`FEEDBACK` in `src/resources.ts`).
    const bucket = Reflect.get(env, 'FEEDBACK') as {
        get(key: string): Promise<{ text(): Promise<string> } | null>
    }
    const object = await bucket.get(LATEST_KEY)
    if (!object) {
        console.log(`No ${LATEST_KEY} in local R2 yet.`)
    } else {
        const file = resolve(APP_DIR, LATEST_KEY)
        await mkdir(dirname(file), { recursive: true })
        await writeFile(file, await object.text(), 'utf8')
        console.log(`Wrote ${file}`)
    }
} finally {
    await dispose()
}
