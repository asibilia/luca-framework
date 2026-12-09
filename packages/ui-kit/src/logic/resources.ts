import { parseSender } from './email-address.ts'
import { bucketNameProblem, resourceNamePart } from './resource-names.ts'

import type { AnyLiveRoomsDecl } from '../live/declaration.ts'

/**
 * The app's Cloudflare resources, declared once (`src/resources.ts`). Pure
 * data: the Alchemy stack (`uiKitApp`, `@alecsibilia/ui-kit/alchemy`), the
 * local workerd config (`vite dev` bindings and `ui-kit preview`) and the
 * server's typed `env` (`bindingsOf`, `@alecsibilia/ui-kit/server`) are all
 * derived from it, so deploy, dev and code can't drift apart.
 *
 * Kit features turn their resources on here:
 * - `sessions`: the kit's `sessions` table (its migration is applied to the
 *   named D1 database next to the app's own, unless `schema: 'app'`) and
 *   the hourly cleanup cron.
 * - `liveRooms`: the room Durable Object namespace and its connect limit,
 *   from the live rooms declaration (`declareLiveRooms`).
 * - `readCache`: Workers Cache in front of the Worker (shared GET reads).
 *
 * @example
 * ```ts
 * export const resources = defineResources({
 *     name: 'my-app',
 *     compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
 *     d1: { DB: { migrations: 'migrations' } },
 *     r2: { FILES: {} },
 *     sessions: { database: 'DB' },
 *     readCache: true,
 * })
 * ```
 */

/** The slice of Cloudflare's `D1Database` server code uses (structural, so tests pass fakes). */
export interface D1Binding {
    prepare(query: string): D1Statement
    /** Runs the statements in one transaction (all or none). */
    batch(statements: D1Statement[]): Promise<unknown[]>
}

/** The slice of D1's prepared statement server code uses. */
export interface D1Statement {
    bind(...values: unknown[]): D1Statement
    first<T = Record<string, unknown>>(): Promise<T | null>
    /** Runs a write; resolves when it committed. */
    run(): Promise<unknown>
    /** Every row (a `SELECT`, or a write with `RETURNING`). */
    all<T = Record<string, unknown>>(): Promise<{ readonly results: T[] }>
}

/** The slice of Cloudflare's `R2Bucket` server code uses. */
export interface R2Binding {
    put(
        key: string,
        value: string,
        options?: {
            readonly httpMetadata?: { readonly contentType?: string }
        }
    ): Promise<unknown>
    head(key: string): Promise<unknown>
}

/** The Workers Rate Limiting binding: counts one call for `key`. */
export interface RateLimitBinding {
    limit(options: {
        readonly key: string
    }): Promise<{ readonly success: boolean }>
}

/** The slice of a Durable Object namespace the Worker uses to route to an object. */
export interface DurableObjectNamespaceBinding {
    idFromName(name: string): unknown
    get(id: unknown): { fetch(request: Request): Promise<Response> }
}

/** One message a `send_email` binding sends. */
export interface SendEmailMessage {
    /** A bare address, or a display name and address. */
    readonly from: string | { readonly name: string; readonly email: string }
    /** One bare address. */
    readonly to: string
    readonly subject: string
    readonly text: string
    readonly html?: string
}

/** The slice of Cloudflare's `SendEmail` binding the kit uses. */
export interface SendEmailBinding {
    send(message: SendEmailMessage): Promise<{ readonly messageId: string }>
}

/** An email sender. `from`: a bare address or `Name <address>`. */
export interface EmailDecl {
    readonly from: string
}

/** A D1 database. `migrations`: the app's SQL folder (relative to the app). */
export interface D1Decl {
    readonly migrations?: string
}

/** A Workers Rate Limiting binding (no backing resource). */
export interface RateLimitDecl {
    /** Account-unique namespace id (a positive integer, as a string). */
    readonly namespaceId: string
    readonly limit: number
    /** Seconds: Cloudflare allows 10 or 60. */
    readonly period: 10 | 60
}

/** A SQLite-backed Durable Object class the Worker exports. */
export interface DurableObjectDecl {
    readonly className: string
    /** The class migration's tag (`v1`, `v2`, ...); migrations run in tag order. */
    readonly migrationTag: string
}

/** Everything an app declares. */
export interface ResourcesDecl {
    /** The Worker's name and every resource's base name (stages add `-<stage>`). */
    readonly name: string
    readonly compatibility: {
        readonly date: string
        readonly flags: readonly string[]
    }
    readonly d1?: { readonly [binding: string]: D1Decl }
    readonly r2?: { readonly [binding: string]: Readonly<Record<never, never>> }
    readonly rateLimits?: { readonly [binding: string]: RateLimitDecl }
    readonly durableObjects?: { readonly [binding: string]: DurableObjectDecl }
    /**
     * Email senders: a `send_email` binding each, bound on `prod` only
     * (elsewhere the binding is absent and mail is logged, not sent).
     */
    readonly email?: { readonly [binding: string]: EmailDecl }
    /** The app's own cron triggers (the sessions cleanup adds its own). */
    readonly crons?: readonly string[]
    /** Kit sessions: the D1 binding that holds the kit's `sessions` table. */
    readonly sessions?: {
        readonly database: string
        /**
         * Who owns the `sessions` table (default `'kit'`). `'kit'`: the kit's
         * migration is applied before the app's. `'app'`: the app's own
         * migrations create `sessions` (the database may be another
         * Worker's, looked up through `use`), and the kit applies none of
         * its own; it checks the app's table has every kit column.
         */
        readonly schema?: 'kit' | 'app'
        /** The expired-session cleanup's cron (default hourly at :17). */
        readonly cron?: string
    }
    readonly liveRooms?: AnyLiveRoomsDecl
    /** Workers Cache in front of the Worker. */
    readonly readCache?: boolean
}

/** What the sessions cleanup cron defaults to. */
export const DEFAULT_SESSIONS_CRON = '17 * * * *'

/** The binding names a group declares (none for a group typed only by its index signature). */
type KeysOf<T> =
    T extends Readonly<Record<string, unknown>>
        ? string extends keyof T
            ? never
            : keyof T
        : never

type LiveRoomBindings<L> = L extends {
    readonly durableObject: { readonly binding: infer B extends string }
}
    ? { readonly [K in B]: DurableObjectNamespaceBinding } & (L extends {
          readonly connectLimit: { readonly binding: infer C extends string }
      }
          ? { readonly [K in C]: RateLimitBinding }
          : unknown)
    : unknown

/** The Worker `env` a declaration gives: one typed binding per declared resource. */
export type EnvOf<R extends ResourcesDecl> = {
    readonly [K in KeysOf<R['d1']>]: D1Binding
} & { readonly [K in KeysOf<R['r2']>]: R2Binding } & {
    readonly [K in KeysOf<R['rateLimits']>]: RateLimitBinding
} & {
    readonly [K in KeysOf<R['durableObjects']>]: DurableObjectNamespaceBinding
} & {
    readonly [K in KeysOf<R['email']>]: SendEmailBinding | undefined
} & LiveRoomBindings<R['liveRooms']>

/** One binding's kind, and a method that proves a value is one. */
export interface BindingSpec {
    readonly kind:
        | 'D1'
        | 'R2'
        | 'rate limit'
        | 'Durable Object namespace'
        | 'send email'
    readonly method: string
}

/** Every binding a declaration gives, by name (what `bindingsOf` checks). */
export function bindingSpecsOf(
    resources: ResourcesDecl
): Readonly<Record<string, BindingSpec>> {
    const specs: Record<string, BindingSpec> = {}
    for (const name of Object.keys(resources.d1 ?? {}))
        specs[name] = { kind: 'D1', method: 'prepare' }
    for (const name of Object.keys(resources.r2 ?? {}))
        specs[name] = { kind: 'R2', method: 'put' }
    for (const name of Object.keys(resources.rateLimits ?? {}))
        specs[name] = { kind: 'rate limit', method: 'limit' }
    for (const name of Object.keys(resources.durableObjects ?? {}))
        specs[name] = { kind: 'Durable Object namespace', method: 'idFromName' }
    for (const name of Object.keys(resources.email ?? {}))
        specs[name] = { kind: 'send email', method: 'send' }
    const rooms = resources.liveRooms
    if (rooms) {
        specs[rooms.durableObject.binding] = {
            kind: 'Durable Object namespace',
            method: 'idFromName',
        }
        if (rooms.connectLimit)
            specs[rooms.connectLimit.binding] = {
                kind: 'rate limit',
                method: 'limit',
            }
    }
    return specs
}

/**
 * Checks a declaration: the sessions database must be a declared D1
 * binding, no binding name may be declared twice, and every R2 binding must
 * make a valid bucket name (deployed `<app>-<part>` and local
 * `<app>-<part>-local`, `resourceNamePart`). Returns the problems (empty
 * when none); `uiKitApp` and the Vite plugin fail on any.
 */
export function resourceProblems(resources: ResourcesDecl): string[] {
    const problems: string[] = []
    for (const binding of Object.keys(resources.r2 ?? {})) {
        const base = `${resources.name}-${resourceNamePart(binding)}`
        for (const bucket of [base, `${base}-local`]) {
            const problem = bucketNameProblem(bucket)
            if (problem === undefined) continue
            problems.push(
                `r2.${binding} makes the bucket name "${bucket}", which ${problem}: an R2 bucket name is 3 to 63 lowercase letters, numbers and dashes, with no dash at the start or end`
            )
            break
        }
    }
    const seen = new Map<string, string>()
    const groups: [string, Readonly<Record<string, unknown>> | undefined][] = [
        ['d1', resources.d1],
        ['r2', resources.r2],
        ['rateLimits', resources.rateLimits],
        ['durableObjects', resources.durableObjects],
        ['email', resources.email],
    ]
    for (const [group, entries] of groups) {
        for (const name of Object.keys(entries ?? {})) {
            const before = seen.get(name)
            if (before)
                problems.push(
                    `binding "${name}" is declared in both ${before} and ${group}`
                )
            seen.set(name, group)
        }
    }
    for (const [name, decl] of Object.entries(resources.email ?? {})) {
        if (parseSender(decl.from) === undefined)
            problems.push(
                `email.${name}.from "${decl.from}" is not an email address`
            )
    }
    const db = resources.sessions?.database
    if (db !== undefined && !(db in (resources.d1 ?? {}))) {
        problems.push(
            `sessions.database "${db}" is not a D1 binding declared in d1`
        )
    } else if (
        db !== undefined &&
        resources.sessions?.schema === 'app' &&
        resources.d1?.[db]?.migrations === undefined
    ) {
        problems.push(
            `sessions.schema is "app" but d1.${db} has no migrations folder`
        )
    }
    return problems
}

/**
 * Declares the app's resources. Returns the declaration unchanged, typed
 * exactly (`const`), so `EnvOf<typeof resources>` names every binding.
 */
export function defineResources<const R extends ResourcesDecl>(
    resources: R
): R {
    return resources
}
