import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { Database } from 'bun:sqlite'

import type {
    D1Binding,
    D1Statement,
    R2Binding,
    RateLimitBinding,
} from '../logic/resources.ts'

/**
 * Fake Worker bindings for server tests (D1 over in-memory SQLite, R2 over
 * a Map, the rate limiter over a counter per key).
 */

/** The kit's own migrations (the `sessions` table), applied before an app's. */
export const KIT_MIGRATIONS_DIR = resolve(import.meta.dir, '../../migrations')

/** The `.sql` files of each folder, in name order, folder by folder. */
function migrationFiles(dirs: readonly string[]): string[] {
    return dirs.flatMap((dir) =>
        readdirSync(dir)
            .filter((file) => file.endsWith('.sql'))
            .sort()
            .map((file) => join(dir, file))
    )
}

/**
 * A D1 binding over in-memory SQLite with the kit's migrations and then the
 * app's (`migrations`: folders, each applied in name order). `writes`
 * counts statements that change rows; `statements` counts every statement
 * run (reads too), and `sessionLookups` the kit's session lookups. With
 * `sessionsSchema: 'app'` the app's migrations create `sessions` and the
 * kit's are not run (as `sessions.schema: 'app'` in the resources).
 */
export function fakeD1(
    options: {
        readonly migrations?: readonly string[]
        readonly sessionsSchema?: 'kit' | 'app'
    } = {}
): D1Binding & {
    readonly writes: () => number
    readonly statements: () => number
    readonly sessionLookups: () => number
    readonly db: Database
} {
    const db = new Database(':memory:')
    const kit = options.sessionsSchema === 'app' ? [] : [KIT_MIGRATIONS_DIR]
    for (const file of migrationFiles([
        ...kit,
        ...(options.migrations ?? []),
    ])) {
        db.exec(readFileSync(file, 'utf8'))
    }
    let writes = 0
    let statements = 0
    let sessionLookups = 0
    const count = (sql: string) => {
        statements += 1
        if (sql.includes('FROM sessions WHERE session_id')) sessionLookups += 1
    }
    const changes = () =>
        (db.query('SELECT total_changes() AS n').get() as { n: number }).n
    const statement = (sql: string, values: unknown[]): D1Statement => ({
        bind: (...next: unknown[]) => statement(sql, next),
        first: async <T>() => {
            count(sql)
            const before = changes()
            const row =
                (db.query(sql).get(...(values as never[])) as T | null) ?? null
            writes += changes() - before
            return row
        },
        run: async () => {
            count(sql)
            const before = changes()
            db.query(sql).run(...(values as never[]))
            writes += changes() - before
            return {}
        },
        all: async <T>() => {
            count(sql)
            const before = changes()
            const results = db.query(sql).all(...(values as never[])) as T[]
            writes += changes() - before
            return { results }
        },
    })
    return {
        db,
        prepare: (sql) => statement(sql, []),
        // Sequential, not a transaction: enough for these tests.
        batch: async (statements) => {
            const results: unknown[] = []
            for (const each of statements) results.push(await each.run())
            return results
        },
        writes: () => writes,
        statements: () => statements,
        sessionLookups: () => sessionLookups,
    }
}

/**
 * A rate limiter allowing `limit` calls per key (no period: a test's run is
 * well inside one). `calls` lists the keys it was asked about.
 */
export function fakeRateLimit(
    limit = 5
): RateLimitBinding & { readonly calls: string[] } {
    const counts = new Map<string, number>()
    const calls: string[] = []
    return {
        calls,
        limit: async ({ key }) => {
            calls.push(key)
            const used = counts.get(key) ?? 0
            if (used >= limit) return { success: false }
            counts.set(key, used + 1)
            return { success: true }
        },
    }
}

export function fakeR2(): R2Binding & {
    readonly objects: Map<string, string>
} {
    const objects = new Map<string, string>()
    return {
        objects,
        put: async (key, value) => {
            objects.set(key, value)
            return {}
        },
        head: async (key) => (objects.has(key) ? {} : null),
    }
}
