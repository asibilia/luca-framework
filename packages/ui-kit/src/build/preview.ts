import { spawn } from 'node:child_process'
import { relative } from 'node:path'

import { loadResources } from './app-modules.ts'

import { LOCAL_D1_VAR } from '../logic/local-d1.ts'
import {
    LOCAL_STATE_DIR,
    migrateLocalD1,
    useLocalD1Files,
    wranglerBin,
    writeLocalConfig,
} from '../vite/local-config.ts'
import { serveLocalD1 } from '../vite/local-d1-file.ts'

/**
 * `ui-kit preview [--port N] [--inspector-port M]`: the built app on local
 * workerd (`wrangler dev`) with every declared binding (D1, R2, Durable
 * Objects, rate limits), from the config the kit writes from the resource
 * declaration. Applies pending D1 migrations first, none to a binding
 * `UI_KIT_D1_FILE_<binding>` points at a sqlite file: that binding is
 * served from the file by this process. Build first.
 */
export async function preview({
    appDir,
    args,
}: {
    readonly appDir: string
    readonly args: readonly string[]
}): Promise<number> {
    // The last one wins: `bun run preview -- --port N` overrides the script's.
    const option = (name: string, fallback: string) => {
        const at = args.lastIndexOf(name)
        return at === -1 ? fallback : (args[at + 1] ?? fallback)
    }
    const port = option('--port', '5401')
    const inspector = option('--inspector-port', String(Number(port) + 1))
    const local = writeLocalConfig({
        appDir,
        resources: await loadResources(appDir),
    })
    const files = await useLocalD1Files(local)
    await migrateLocalD1(local)
    const served = await serveLocalD1(files)
    const urls = served.urls
    const vars =
        urls === undefined
            ? []
            : ['--var', `${LOCAL_D1_VAR}:${JSON.stringify(urls)}`]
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
            ...vars,
        ],
        {
            cwd: appDir,
            stdio: 'inherit',
            env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
        }
    )
    // Stopping preview stops wrangler too: an orphaned `wrangler dev` would
    // keep the port, serving with a given file's D1 server gone.
    const stop = (signal: NodeJS.Signals) => () => child.kill(signal)
    const onInt = stop('SIGINT')
    const onTerm = stop('SIGTERM')
    process.once('SIGINT', onInt)
    process.once('SIGTERM', onTerm)
    return new Promise((done) =>
        child.on('exit', (code) => {
            process.off('SIGINT', onInt)
            process.off('SIGTERM', onTerm)
            served.stop()
            done(code ?? 1)
        })
    )
}
