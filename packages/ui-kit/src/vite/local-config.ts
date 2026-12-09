import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { promisify } from 'node:util'

import { openSqliteFile } from './local-d1-file.ts'

import {
    assembleMigrations,
    GENERATED_DIR,
    kitSessionsColumns,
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

/** The built Worker module, under the app (`vite build`'s output). */
export const BUILT_WORKER = 'dist/server/server.js'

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
    /** The D1 binding that holds the kit's `sessions` table, if any. */
    readonly sessionsDatabase?: string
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
        main: rel(resolve(appDir, BUILT_WORKER)),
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
        sessionsDatabase: resources.sessions?.database,
    }
}

/** The env var prefix naming a given sqlite file for a D1 binding. */
export const D1_FILE_PREFIX = 'UI_KIT_D1_FILE_'

function filesFor({
    bindings,
    env,
}: {
    bindings: readonly string[]
    env: Readonly<Record<string, string | undefined>>
}): Record<string, string> {
    const out: Record<string, string> = {}
    const names = Object.keys(env)
        .filter((key) => key.startsWith(D1_FILE_PREFIX))
        .sort()
    for (const key of names) {
        const path = env[key]
        if (path === undefined) continue
        const binding = key.slice(D1_FILE_PREFIX.length)
        if (!bindings.includes(binding)) {
            const has = [...bindings].sort().join(', ') || 'none'
            throw new Error(
                `${key} names no D1 binding in resources (d1 has ${has}).`
            )
        }
        if (!isAbsolute(path)) {
            throw new Error(`${key} must be an absolute path; got "${path}".`)
        }
        if (!existsSync(path)) {
            throw new Error(`${key} is "${path}", but no file is there.`)
        }
        out[binding] = path
    }
    return out
}

/**
 * The sqlite files `UI_KIT_D1_FILE_<binding>` names, by D1 binding (`env`
 * is `process.env` in use). Read only by `vite dev` and `ui-kit preview`.
 * Throws for a relative path, a missing file, or a variable that names no
 * declared D1 binding (the first such variable in name order).
 */
export function localD1Files({
    resources,
    env,
}: {
    resources: ResourcesDecl
    env: Readonly<Record<string, string | undefined>>
}): Readonly<Record<string, string>> {
    return filesFor({ bindings: Object.keys(resources.d1 ?? {}), env })
}

/**
 * The columns of a sqlite file's `sessions` table (`PRAGMA table_info`),
 * lowercase: sqlite column names are case-insensitive.
 */
async function sessionColumnsOf(file: string): Promise<string[]> {
    const names = (rows: readonly unknown[]): string[] =>
        rows.flatMap((row) => {
            const name: unknown =
                typeof row === 'object' && row !== null
                    ? Reflect.get(row, 'name')
                    : undefined
            return typeof name === 'string' ? [name.toLowerCase()] : []
        })
    const db = await openSqliteFile(file)
    try {
        return names(db.all('PRAGMA table_info(sessions)', []))
    } finally {
        db.close()
    }
}

/**
 * The given files (`UI_KIT_D1_FILE_<binding>`) `vite dev` and `ui-kit
 * preview` serve those D1 bindings from, by binding, checked at start: the
 * sessions database's file must have the kit's `sessions` columns. workerd
 * can't share a file with another process, so the tooling answers these
 * bindings itself (`./local-d1-client.ts`).
 */
export async function useLocalD1Files(
    config: LocalConfig
): Promise<Readonly<Record<string, string>>> {
    const files = filesFor({ bindings: config.d1, env: process.env })
    const sessionsFile =
        config.sessionsDatabase === undefined
            ? undefined
            : files[config.sessionsDatabase]
    if (sessionsFile !== undefined) {
        const key = `${D1_FILE_PREFIX}${config.sessionsDatabase}`
        const have = await sessionColumnsOf(sessionsFile)
        if (have.length === 0) {
            throw new Error(
                `${key}: ${sessionsFile} has no sessions table, and the kit applies no migrations to a given file.`
            )
        }
        const lacks = kitSessionsColumns().filter((c) => !have.includes(c))
        if (lacks.length > 0) {
            throw new Error(
                `${key}: ${sessionsFile}'s sessions table lacks the kit's columns ${lacks.join(', ')}.`
            )
        }
    }
    return files
}

const WRANGLER_BINS: readonly [string, ...string[]] =
    process.platform === 'win32'
        ? ['wrangler.cmd', 'wrangler.exe', 'wrangler']
        : ['wrangler']

/**
 * The `wrangler` command in the app or a parent workspace's hoisted
 * `node_modules/.bin`. Walks up from `appDir` so an app-local binary takes
 * precedence over a workspace-root binary.
 */
export function wranglerBin(appDir: string): string {
    const start = resolve(appDir)
    let dir = start
    for (;;) {
        for (const name of WRANGLER_BINS) {
            const candidate = join(dir, 'node_modules', '.bin', name)
            if (existsSync(candidate)) return candidate
        }
        const parent = dirname(dir)
        if (parent === dir) {
            throw new Error(
                `wrangler not found: no node_modules/.bin/${WRANGLER_BINS[0]} at or above "${start}".`
            )
        }
        dir = parent
    }
}

/**
 * Applies pending migrations to every local D1 database (no-op when up to
 * date), but none to a binding `UI_KIT_D1_FILE_<binding>` gives a file:
 * that file's owner applies them.
 */
export async function migrateLocalD1(config: LocalConfig): Promise<void> {
    const files = filesFor({ bindings: config.d1, env: process.env })
    const toMigrate = config.d1.filter(
        (binding) => files[binding] === undefined
    )
    if (toMigrate.length === 0) return
    const bin = wranglerBin(config.appDir)
    for (const binding of toMigrate) {
        await promisify(execFile)(
            bin,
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
