import { spawn } from 'node:child_process'
import { relative } from 'node:path'

import { loadResources } from './app-modules.ts'

import {
    LOCAL_STATE_DIR,
    migrateLocalD1,
    wranglerBin,
    writeLocalConfig,
} from '../vite/local-config.ts'

/**
 * `ui-kit preview [--port N] [--inspector-port M]`: the built app on local
 * workerd (`wrangler dev`) with every declared binding (D1, R2, Durable
 * Objects, rate limits), from the config the kit writes from the resource
 * declaration. Applies pending D1 migrations first. Build first.
 */
export async function preview({
    appDir,
    args,
}: {
    readonly appDir: string
    readonly args: readonly string[]
}): Promise<number> {
    const option = (name: string, fallback: string) => {
        const at = args.indexOf(name)
        return at === -1 ? fallback : (args[at + 1] ?? fallback)
    }
    const port = option('--port', '5401')
    const inspector = option('--inspector-port', String(Number(port) + 1))
    const local = writeLocalConfig({
        appDir,
        resources: await loadResources(appDir),
    })
    await migrateLocalD1(local)
    const child = spawn(
        wranglerBin(appDir),
        [
            'dev',
            '-c',
            relative(appDir, local.wranglerPath),
            '--persist-to',
            LOCAL_STATE_DIR,
            '--ip',
            '127.0.0.1',
            '--port',
            port,
            '--inspector-port',
            inspector,
        ],
        {
            cwd: appDir,
            stdio: 'inherit',
            env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
        }
    )
    return new Promise((done) => child.on('exit', (code) => done(code ?? 1)))
}
