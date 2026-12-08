import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'

import {
    decodeLocalD1Request,
    type LocalD1Query,
    type LocalD1Request,
} from './local-d1-client.ts'

import { durableObjectsOf } from '../alchemy/wrangler-config.ts'
import type { ResourcesDecl } from '../logic/resources.ts'

/**
 * The local side of a given sqlite file (`UI_KIT_D1_FILE_<binding>`): one
 * connection (`bun:sqlite` under Bun, `node:sqlite` under Node) answering
 * the D1 client's requests. It never changes the file's journal mode; it
 * waits up to 5 s for the other process's write lock. Also the lines the
 * tooling's generated entries use to give workerd the file.
 */

/** The `withLocalD1` module, which a generated entry imports (wrangler bundles it). */
export const LOCAL_D1_MODULE = fileURLToPath(
    new URL(
        `./local-d1-client${import.meta.url.endsWith('.ts') ? '.ts' : '.js'}`,
        import.meta.url
    )
)

/**
 * Generated entry lines that give each declared Durable Object class the
 * given files: a subclass of the same name, exported from the entry (so it
 * shadows the class `export *` re-exports), whose `env` goes through
 * `withLocalD1`. `from` is the module that exports the classes; the entry
 * imports `withLocalD1` itself.
 */
export function localD1ObjectLines({
    resources,
    from,
}: {
    readonly resources: ResourcesDecl
    readonly from: string
}): string[] {
    const classes = [
        ...new Set(durableObjectsOf(resources).map(([, name]) => name)),
    ]
    if (classes.length === 0) return []
    return [
        `import * as localD1Objects from ${JSON.stringify(from)}`,
        ...classes.map(
            (name) =>
                `export class ${name} extends localD1Objects.${name} { constructor(ctx, env) { super(ctx, withLocalD1(env)) } }`
        ),
    ]
}

type SqlValue = string | number | bigint | null | Uint8Array

/** One open sqlite file. */
export interface SqliteFile {
    all(sql: string, params: SqlValue[]): unknown[]
    get(sql: string, params: SqlValue[]): unknown
    run(
        sql: string,
        params: SqlValue[]
    ): { changes: number | bigint; lastInsertRowid: number | bigint }
    exec(sql: string): void
    close(): void
}

/** Opens an existing sqlite file (never creates one). */
export async function openSqliteFile(file: string): Promise<SqliteFile> {
    if ('bun' in process.versions) {
        const { Database } = await import('bun:sqlite')
        const db = new Database(file, { readwrite: true, create: false })
        db.exec('PRAGMA busy_timeout = 5000')
        return {
            all: (sql, params) => db.prepare(sql).all(...params),
            get: (sql, params) => db.prepare(sql).get(...params),
            run: (sql, params) => db.prepare(sql).run(...params),
            exec: (sql) => db.exec(sql),
            close: () => db.close(),
        }
    }
    const { DatabaseSync } = await import('node:sqlite')
    const db = new DatabaseSync(file)
    db.exec('PRAGMA busy_timeout = 5000')
    return {
        all: (sql, params) => db.prepare(sql).all(...params),
        get: (sql, params) => db.prepare(sql).get(...params),
        run: (sql, params) => db.prepare(sql).run(...params),
        exec: (sql) => db.exec(sql),
        close: () => db.close(),
    }
}

/** A bound value as D1 takes it: booleans as 1 or 0, `undefined` as null. */
function sqlValue(value: unknown): SqlValue {
    if (typeof value === 'boolean') return value ? 1 : 0
    if (value === undefined || value === null) return null
    if (value instanceof ArrayBuffer) return new Uint8Array(value)
    if (
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'bigint' ||
        value instanceof Uint8Array
    )
        return value
    throw new Error(`D1_TYPE_ERROR: Type '${typeof value}' not supported`)
}

/** JSON text, bigints as numbers and blobs as arrays of bytes (as D1 gives them). */
function json(value: unknown): string {
    // `bun:sqlite` and `node:sqlite` give a blob as a plain `Uint8Array`.
    return JSON.stringify(value, (_key, each: unknown) => {
        if (each instanceof Uint8Array) return Array.from(each)
        if (typeof each === 'bigint') return Number(each)
        return each
    })
}

function answer(db: SqliteFile, query: LocalD1Query): unknown {
    const params = query.params.map(sqlValue)
    if (query.mode === 'first') return db.get(query.sql, params) ?? null
    if (query.mode === 'all') {
        return { success: true, results: db.all(query.sql, params), meta: {} }
    }
    const done = db.run(query.sql, params)
    return {
        success: true,
        results: [],
        meta: {
            changes: Number(done.changes),
            last_row_id: Number(done.lastInsertRowid),
        },
    }
}

/** Answers one D1 client request as JSON text (`{ ok, value }` or `{ ok, error }`). */
export function answerLocalD1(db: SqliteFile, request: LocalD1Request): string {
    try {
        if ('query' in request) {
            return json({ ok: true, value: answer(db, request.query) })
        }
        db.exec('BEGIN')
        try {
            const value = request.batch.map((each) => answer(db, each))
            db.exec('COMMIT')
            return json({ ok: true, value })
        } catch (error) {
            db.exec('ROLLBACK')
            throw error
        }
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return JSON.stringify({ ok: false, error: `D1_ERROR: ${message}` })
    }
}

/**
 * Serves each given sqlite file's D1 queries on 127.0.0.1 (a random port,
 * behind a random path), for a Worker in workerd: `urls` (by binding) is
 * the `UI_KIT_LOCAL_D1` var's value, or `undefined` for no files.
 */
export async function serveLocalD1(
    files: Readonly<Record<string, string>>
): Promise<{
    readonly urls: Readonly<Record<string, string>> | undefined
    stop(): void
}> {
    const entries = Object.entries(files)
    if (entries.length === 0) return { urls: undefined, stop: () => undefined }
    const dbs = new Map<string, SqliteFile>()
    try {
        for (const [binding, file] of entries) {
            dbs.set(binding, await openSqliteFile(file))
        }
    } catch (error) {
        for (const db of dbs.values()) db.close()
        throw error
    }
    const token = crypto.randomUUID()
    // The database a request's path names, behind the token, or undefined.
    const dbOf = (path: string, method: string): SqliteFile | undefined => {
        const [, given, binding] = path.split('/')
        return given === token && method === 'POST'
            ? dbs.get(binding ?? '')
            : undefined
    }
    const reply = (db: SqliteFile, text: string): string => {
        try {
            return answerLocalD1(db, decodeLocalD1Request(text))
        } catch {
            return JSON.stringify({ ok: false, error: 'D1_ERROR: bad request' })
        }
    }
    const listening = await listen(async (path, method, body) => {
        const db = dbOf(path, method)
        return db ? reply(db, await body()) : undefined
    })
    const urls = Object.fromEntries(
        entries.map(([binding]) => [
            binding,
            `http://127.0.0.1:${listening.port}/${token}/${binding}`,
        ])
    )
    return {
        urls,
        stop: () => {
            listening.stop()
            for (const db of dbs.values()) db.close()
        },
    }
}

/** Gives a request's JSON answer, or undefined for a 404. */
type Answer = (
    path: string,
    method: string,
    body: () => Promise<string>
) => Promise<string | undefined>

/**
 * An HTTP server on 127.0.0.1 (a random port): `Bun.serve` under Bun
 * (`ui-kit preview`, and `vite dev` run by Bun), else `node:http`.
 */
async function listen(
    answer: Answer
): Promise<{ readonly port: number; stop(): void }> {
    const json = { 'content-type': 'application/json' }
    if (typeof Bun !== 'undefined') {
        const server = Bun.serve({
            hostname: '127.0.0.1',
            port: 0,
            fetch: async (request) => {
                const path = new URL(request.url).pathname
                const body = await answer(path, request.method, () =>
                    request.text()
                )
                return body === undefined
                    ? new Response('Not found', { status: 404 })
                    : new Response(body, { headers: json })
            },
        })
        return {
            port: Number(server.port),
            stop: () => void server.stop(true),
        }
    }
    const server = createServer((request, response) => {
        const text = new Promise<string>((done) => {
            const chunks: Buffer[] = []
            request.on('data', (chunk: Buffer) => chunks.push(chunk))
            request.on('end', () =>
                done(Buffer.concat(chunks).toString('utf8'))
            )
        })
        const path = (request.url ?? '').split('?')[0] ?? ''
        void answer(path, request.method ?? '', () => text).then((body) => {
            if (body === undefined) response.writeHead(404).end('Not found')
            else response.writeHead(200, json).end(body)
        })
    })
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
    const { port } = server.address() as AddressInfo
    return {
        port,
        stop: () => {
            server.closeAllConnections()
            server.close()
        },
    }
}
