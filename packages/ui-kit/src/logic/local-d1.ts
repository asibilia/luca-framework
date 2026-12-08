import type { D1Binding, D1Statement } from './resources.ts'

/**
 * Internal (not exported from `/logic`): a D1 binding over a given local
 * sqlite file (`UI_KIT_D1_FILE_<binding>`, local tooling only). workerd
 * can't open a file another process owns, so `vite dev` answers these
 * queries in its own process and `ui-kit preview` from a server on
 * 127.0.0.1, named to the Worker by the `UI_KIT_LOCAL_D1` var. The Worker,
 * the dev side Worker that runs the Durable Objects and the live room
 * Durable Object wrap their `env` with `withLocalD1`; an app's own Durable
 * Object class gets workerd's `env`. A deployed Worker never has that var,
 * so it never changes `env`. Here so `worker` and `live/server` share it.
 */

/** The var `ui-kit preview` sets: JSON, `{ [binding]: url }`. */
export const LOCAL_D1_VAR = 'UI_KIT_LOCAL_D1'

/** One statement: its SQL, its bound values, and how it's read. */
export interface LocalD1Query {
    readonly sql: string
    readonly params: readonly unknown[]
    readonly mode: 'first' | 'run' | 'all'
}

/** What the client sends: one statement, or a batch run in one transaction. */
export type LocalD1Request =
    | { readonly query: LocalD1Query }
    | { readonly batch: readonly LocalD1Query[] }

/** The JSON key a bound `Uint8Array` or `ArrayBuffer` travels under. */
const BYTES_KEY = '$ui-kit-bytes'

/** A request as JSON text, bound bytes as `{ "$ui-kit-bytes": number[] }`. */
export function encodeLocalD1Request(request: LocalD1Request): string {
    // The holder's own value, before a `Buffer`'s `toJSON` reshapes it.
    return JSON.stringify(request, function (key: string, value: unknown) {
        const raw: unknown = Reflect.get(this as object, key)
        return raw instanceof Uint8Array || raw instanceof ArrayBuffer
            ? { [BYTES_KEY]: Array.from(new Uint8Array(raw)) }
            : value
    })
}

/** The request `encodeLocalD1Request` wrote, bound bytes as `Uint8Array`. */
export function decodeLocalD1Request(text: string): LocalD1Request {
    return JSON.parse(text, (_key, value: unknown) => {
        if (typeof value !== 'object' || value === null) return value
        const bytes: unknown = Reflect.get(value, BYTES_KEY)
        return Array.isArray(bytes) ? Uint8Array.from(bytes) : value
    })
}

/** Sends a request and gives the answer's JSON text (`{ ok, value }` or `{ ok, error }`). */
export type LocalD1Send = (request: LocalD1Request) => Promise<string>

/** A D1 binding whose statements go through `send`. */
export function localD1Binding(send: LocalD1Send): D1Binding {
    const queries = new WeakMap<D1Statement, LocalD1Query>()
    const ask = async (request: LocalD1Request) => {
        const answer = JSON.parse(await send(request))
        if (answer?.ok !== true) throw new Error(String(answer?.error))
        return answer.value
    }
    const statement = (sql: string, params: unknown[]): D1Statement => {
        const made: D1Statement = {
            bind: (...values: unknown[]) => statement(sql, values),
            first: () => ask({ query: { sql, params, mode: 'first' } }),
            run: () => ask({ query: { sql, params, mode: 'run' } }),
            all: () => ask({ query: { sql, params, mode: 'all' } }),
        }
        queries.set(made, { sql, params, mode: 'all' })
        return made
    }
    return {
        prepare: (sql) => statement(sql, []),
        batch: (statements) =>
            ask({
                batch: statements.flatMap((each) => {
                    const query = queries.get(each)
                    if (!query) throw new Error('not a statement of this D1')
                    return [query]
                }),
            }),
    }
}

const wrapped = new WeakMap<object, unknown>()

/**
 * `env` with each binding `UI_KIT_LOCAL_D1` names replaced by a D1 binding
 * over its URL (a given file), else `env` as is. Wrapping twice is a no-op.
 */
export function withLocalD1(env: unknown): unknown {
    if (typeof env !== 'object' || env === null) return env
    const spec: unknown = Reflect.get(env, LOCAL_D1_VAR)
    if (typeof spec !== 'string') return env
    const known = wrapped.get(env)
    if (known !== undefined) return known
    const urls: unknown = JSON.parse(spec)
    const out: Record<string, unknown> = { ...env }
    if (typeof urls === 'object' && urls !== null) {
        for (const [binding, url] of Object.entries(urls)) {
            if (typeof url !== 'string') continue
            out[binding] = localD1Binding(async (request) => {
                const response = await fetch(url, {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: encodeLocalD1Request(request),
                })
                return response.text()
            })
        }
    }
    wrapped.set(env, out)
    wrapped.set(out, out)
    return out
}
