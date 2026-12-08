import { getPlatformProxy, type PlatformProxy } from 'wrangler'

import {
    migrateLocalD1,
    useLocalD1Files,
    type LocalConfig,
} from './local-config.ts'
import {
    answerLocalD1,
    openSqliteFile,
    type SqliteFile,
} from './local-d1-file.ts'

import { localD1Binding } from '../logic/local-d1.ts'

/**
 * Dev only: the local platform `vite dev` gives each request (wrangler's
 * `getPlatformProxy`: Miniflare D1, R2 and rate limits over the same
 * `.wrangler/state` `ui-kit preview` uses). On first use it applies the D1
 * migrations locally, so a fresh `vite dev` needs no setup step; a binding
 * `UI_KIT_D1_FILE_<binding>` names uses that sqlite file, unmigrated.
 *
 * Its state (one platform per dev server process, on `globalThis`) is dev
 * tooling, never in a build: Vite's server-module reloads reuse it instead
 * of starting another Miniflare on the same state directory.
 */

type Proxy = PlatformProxy

const holder = globalThis as typeof globalThis & {
    __uiKitDevPlatform?: Promise<Proxy>
}

async function startPlatform(config: LocalConfig): Promise<Proxy> {
    const files = await useLocalD1Files(config)
    await migrateLocalD1(config)
    const proxy = await getPlatformProxy({
        configPath: config.platformPath,
        persist: { path: `${config.stateDir}/v3` },
    })
    if (Object.keys(files).length === 0) return proxy
    // A given sqlite file is answered here, in this process (see
    // `src/worker/local-d1.ts`), in place of Miniflare's D1.
    const env: Record<string, unknown> = { ...proxy.env }
    const opened: SqliteFile[] = []
    try {
        for (const [binding, file] of Object.entries(files)) {
            const db = await openSqliteFile(file)
            opened.push(db)
            env[binding] = localD1Binding(async (request) =>
                answerLocalD1(db, request)
            )
        }
    } catch (error) {
        for (const db of opened) db.close()
        await proxy.dispose()
        throw error
    }
    return {
        ...proxy,
        env,
        dispose: async () => {
            for (const db of opened) db.close()
            await proxy.dispose()
        },
    }
}

async function resetPlatform(): Promise<void> {
    const current = holder.__uiKitDevPlatform
    holder.__uiKitDevPlatform = undefined
    if (!current) return
    try {
        await (await current).dispose()
    } catch {
        // Already dead or never started: nothing left to release.
    }
}

/**
 * Whether a platform still answers, with every binding the app needs (a
 * platform started from an older declaration is replaced, so a config
 * change needs no restart). Catches Miniflare's "poisoned stub" errors
 * after an HMR reload too.
 */
async function isAlive(
    proxy: Proxy,
    names: readonly string[]
): Promise<boolean> {
    const env: unknown = proxy.env
    const bindingOf = (name: string): unknown =>
        typeof env === 'object' && env !== null
            ? Reflect.get(env, name)
            : undefined
    const missing = names.filter((name) => bindingOf(name) === undefined)
    if (missing.length > 0) {
        console.warn(
            `[ui-kit dev] local platform lacks ${missing.join(', ')}; restarting it`
        )
        return false
    }
    try {
        await Promise.all(
            names.map((name) => {
                const binding = bindingOf(name)
                if (typeof binding !== 'object' || binding === null) return
                const prepare: unknown = Reflect.get(binding, 'prepare')
                if (typeof prepare === 'function') {
                    // A D1 database: one trivial read.
                    return Reflect.apply(prepare, binding, ['SELECT 1']).first()
                }
                return undefined
            })
        )
        return true
    } catch {
        return false
    }
}

/**
 * The platform for this request: starts one if none, replaces a dead one
 * once per request. A second failure goes to the request as an error.
 */
export async function devPlatform(
    config: LocalConfig,
    names: readonly string[]
): Promise<Proxy> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
        holder.__uiKitDevPlatform ??= startPlatform(config)
        try {
            const proxy = await holder.__uiKitDevPlatform
            if (await isAlive(proxy, names)) return proxy
            console.warn(
                '[ui-kit dev] local platform stopped answering; restarting it'
            )
        } catch (error) {
            console.warn(
                `[ui-kit dev] local platform failed to start: ${String(error)}`
            )
        }
        await resetPlatform()
    }
    holder.__uiKitDevPlatform ??= startPlatform(config)
    return holder.__uiKitDevPlatform
}
