import { execFile } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { promisify } from 'node:util'

import {
    assembleMigrations,
    GENERATED_DIR,
    sessionsSchemaProblems,
} from '../alchemy/migrations.ts'
import { wranglerConfig } from '../alchemy/wrangler-config.ts'
import { resourceProblems, type ResourcesDecl } from '../logic/resources.ts'

/**
 * The local workerd files an app's tooling writes under `.ui-kit/` (never
 * committed): the assembled D1 migrations and `wrangler.json`, made from
 * the resource declaration. `vite dev` (platform proxy), `ui-kit preview`
 * (`wrangler dev`) and the dev Durable Object Worker read them.
 */

/** Where local workerd keeps its state (D1, R2, Durable Objects), under the app. */
export const LOCAL_STATE_DIR = '.wrangler/state'

/** The paths `writeLocalConfig` wrote. */
export interface LocalConfig {
    readonly appDir: string
    /** `.ui-kit/wrangler.json` (the main Worker: built `main`, static assets). */
    readonly wranglerPath: string
    /**
     * `.ui-kit/wrangler.platform.json`: the same bindings without the
     * Durable Objects, for `vite dev`'s platform proxy (it can't run an
     * object that lives in the main Worker; the dev side Worker runs them).
     */
    readonly platformPath: string
    /** `wrangler dev --persist-to` / `getPlatformProxy` persist path. */
    readonly stateDir: string
    /** The D1 bindings, to migrate locally. */
    readonly d1: readonly string[]
}

/** Writes `.ui-kit/migrations/<binding>/` and `.ui-kit/wrangler.json` for the app. */
export function writeLocalConfig({
    appDir,
    resources,
}: {
    appDir: string
    resources: ResourcesDecl
}): LocalConfig {
    const problems = resourceProblems(resources)
    if (problems.length === 0) {
        problems.push(...sessionsSchemaProblems({ appDir, resources }))
    }
    if (problems.length > 0) {
        throw new Error(`ui-kit resources: ${problems.join('; ')}`)
    }
    const outDir = resolve(appDir, GENERATED_DIR)
    mkdirSync(outDir, { recursive: true })
    const migrations = assembleMigrations({ appDir, resources })
    const rel = (path: string) => relative(outDir, path)
    const config = wranglerConfig({
        resources,
        name: `${resources.name}-local`,
        main: rel(resolve(appDir, 'dist/server/server.js')),
        assets: rel(resolve(appDir, 'dist/client')),
        migrations: Object.fromEntries(
            Object.entries(migrations).map(([b, dir]) => [b, rel(dir)])
        ),
    })
    const wranglerPath = join(outDir, 'wrangler.json')
    writeFileSync(wranglerPath, `${JSON.stringify(config, null, 4)}\n`)
    const {
        durable_objects: _objects,
        migrations: _classes,
        ...platform
    } = config
    const platformPath = join(outDir, 'wrangler.platform.json')
    writeFileSync(platformPath, `${JSON.stringify(platform, null, 4)}\n`)
    return {
        appDir,
        wranglerPath,
        platformPath,
        stateDir: resolve(appDir, LOCAL_STATE_DIR),
        d1: Object.keys(resources.d1 ?? {}),
    }
}

/** The `wrangler` command in the app (its own dependency). */
export function wranglerBin(appDir: string): string {
    return resolve(appDir, 'node_modules/.bin/wrangler')
}

/** Applies pending migrations to every local D1 database (no-op when up to date). */
export async function migrateLocalD1(config: LocalConfig): Promise<void> {
    for (const binding of config.d1) {
        await promisify(execFile)(
            wranglerBin(config.appDir),
            [
                'd1',
                'migrations',
                'apply',
                binding,
                '--local',
                '-c',
                config.wranglerPath,
                '--persist-to',
                config.stateDir,
            ],
            {
                cwd: config.appDir,
                env: {
                    ...process.env,
                    CI: '1',
                    WRANGLER_SEND_METRICS: 'false',
                },
            }
        )
    }
}
