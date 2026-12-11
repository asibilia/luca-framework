import { resolve } from 'node:path'

import * as Cloudflare from '@alchemy.run/cloudflare'
import * as Alchemy from 'alchemy'
import { Stage } from 'alchemy'
import * as Effect from 'effect/Effect'

import { liveRoomsBindings } from './live-rooms.ts'
import {
    assembleMigrations,
    migrationsFolder,
    sessionsSchemaProblems,
} from './migrations.ts'
import { PRODUCTION_STAGE, stageResourceNames } from './stage.ts'
import { cronsOf, durableObjectsOf, rateLimitsOf } from './wrangler-config.ts'

import { senderAddress } from '../logic/email-address.ts'
import { resourceProblems, type ResourcesDecl } from '../logic/resources.ts'

/** An app-made D1 database or R2 bucket the kit's Worker binds as-is. */
export type UsedResource = Cloudflare.D1.Database | Cloudflare.R2.Bucket

/**
 * Worker placement option on `uiKitWorker` / `uiKitApp`: a Cloudflare
 * placement object (passed through as-is), or `'none'` to omit `placement`
 * even when the Worker binds a D1 database.
 */
export type WorkerPlacementOption = Cloudflare.WorkerPlacement | 'none'

function isD1Resource(value: UsedResource | undefined): boolean {
    if (value === undefined || typeof value !== 'object') return false
    const record = value as {
        readonly Type?: unknown
        readonly lookupType?: unknown
    }
    const kind =
        typeof record.Type === 'string'
            ? record.Type
            : typeof record.lookupType === 'string'
              ? record.lookupType
              : undefined
    return kind !== undefined && /D1/i.test(kind)
}

/**
 * Effective Worker placement: `'none'` omits `placement`, an explicit
 * placement object passes through as-is, and omitting `placement` defaults
 * to Smart Placement (`{ mode: 'smart' }`) whenever the Worker binds any D1
 * database (declared in `resources.d1` or passed in `use`).
 */
function resolvePlacement({
    placement,
    resources,
    use,
}: {
    readonly placement: WorkerPlacementOption | undefined
    readonly resources: ResourcesDecl
    readonly use: Readonly<Record<string, UsedResource>>
}): Cloudflare.WorkerPlacement | undefined {
    if (placement === 'none') return undefined
    if (placement !== undefined) return placement
    const hasD1 =
        Object.keys(resources.d1 ?? {}).length > 0 ||
        Object.values(use).some(isD1Resource)
    return hasD1 ? { mode: 'smart' } : undefined
}

/**
 * The sessions database's merged migrations folder: the kit's `sessions`
 * migration, then the app's. Give it to an app-made sessions database
 * (`Cloudflare.D1.Database(..., { migrations: uiKitMigrations(...) })`)
 * that is passed to `uiKitWorker` through `use`.
 */
export function uiKitMigrations({
    appDir,
    resources,
}: {
    readonly appDir: string
    readonly resources: ResourcesDecl
}): string {
    const binding = resources.sessions?.database
    if (binding === undefined) {
        throw new Error('uiKitMigrations: resources declare no sessions.')
    }
    const folder = assembleMigrations({ appDir, resources })[binding]
    if (folder === undefined) {
        throw new Error(
            `uiKitMigrations: sessions.database ${binding} is not a D1 binding in resources.`
        )
    }
    return folder
}

/** The folder a D1 `migrations` prop points at (a path or `{ dir }`). */
function migrationsDirOf(value: unknown): string | undefined {
    if (typeof value === 'string') return value
    if (typeof value === 'object' && value !== null && 'dir' in value) {
        return typeof value.dir === 'string' ? value.dir : undefined
    }
    return undefined
}

/** The kit's non-storage bindings: Durable Objects, rate limits, live rooms. */
function kitBindings(resources: ResourcesDecl): Cloudflare.WorkerBindingProps {
    const env: Cloudflare.WorkerBindingProps = {}
    for (const [binding, className] of durableObjectsOf(resources)) {
        env[binding] = Cloudflare.DurableObject(className)
    }
    for (const [name, decl] of rateLimitsOf(resources)) {
        env[name] = Cloudflare.RateLimit(name, {
            namespaceId: decl.namespaceId,
            simple: { limit: decl.limit, period: decl.period },
        })
    }
    if (resources.liveRooms) {
        Object.assign(env, liveRoomsBindings(resources.liveRooms))
    }
    return env
}

/** Why the options can't make a Worker, or `undefined`. */
function optionProblem({
    resources,
    appDir,
    use,
    env,
    kit,
    stage,
    domain,
    workersDev,
}: {
    resources: ResourcesDecl
    appDir: string
    use: Readonly<Record<string, UsedResource>>
    env: Cloudflare.WorkerBindingProps
    kit: Cloudflare.WorkerBindingProps
    stage: string
    domain: Cloudflare.WorkerProps['domain']
    workersDev: boolean
}): string | undefined {
    const storage = [
        ...Object.keys(resources.d1 ?? {}),
        ...Object.keys(resources.r2 ?? {}),
    ]
    const unknownUse = Object.keys(use).find((b) => !storage.includes(b))
    if (unknownUse !== undefined) {
        return `uiKitWorker: use.${unknownUse} is not a D1 or R2 binding in resources.`
    }
    const clash = Object.keys(env).find(
        (name) => storage.includes(name) || Object.hasOwn(kit, name)
    )
    if (clash !== undefined) {
        return `uiKitWorker: env.${clash} clashes with a kit binding.`
    }
    const sessions = resources.sessions?.database
    // An app-owned sessions table needs no kit migration on a used database.
    const kitOwned = resources.sessions?.schema !== 'app'
    if (sessions !== undefined && kitOwned && Object.hasOwn(use, sessions)) {
        const props: object | undefined = use[sessions]?.Props
        const given = migrationsDirOf(
            props && 'migrations' in props ? props.migrations : undefined
        )
        const merged = migrationsFolder({ appDir, binding: sessions })
        if (given === undefined || resolve(appDir, given) !== merged) {
            return 'uiKitWorker: the sessions database came from use, so give it migrationsDir: uiKitMigrations({ appDir, resources }).'
        }
    }
    if (stage === PRODUCTION_STAGE && !workersDev && !domain) {
        return 'uiKitWorker: prod has no domain and workersDev is off, so the Worker would be unreachable. Set domain or workersDev.'
    }
    return undefined
}

/**
 * The kit's Worker inside an app-owned `Alchemy.Stack`, beside the app's
 * other Workers: every D1 database and R2 bucket in `resources` (made with
 * the kit's stage names, unless the app passes its own in `use`), the
 * Durable Objects, rate limits, live rooms, email senders (`send_email`,
 * on `prod` only), crons (with the sessions cleanup) and Workers Cache, then the Worker with all of them in its `env`
 * plus the app's `env`. `workersDev` defaults to off on `prod` and on for
 * PR previews. `placement` defaults to Smart Placement (`{ mode: 'smart' }`)
 * whenever the Worker binds any D1 database (pass `'none'` to opt out, or an
 * explicit placement object to override). Returns the Worker and every
 * resource it made, by binding.
 *
 * @example
 * ```ts
 * // alchemy.run.ts
 * export default Alchemy.Stack('armory', { providers, state },
 *     Effect.gen(function* () {
 *         const DB = yield* Cloudflare.D1.Database('DB', {
 *             name: 'armory',
 *             migrations: uiKitMigrations({ appDir, resources }),
 *         }).pipe(Alchemy.RemovalPolicy.protect(true))
 *         const { worker } = yield* uiKitWorker({
 *             resources, appDir, use: { DB }, domain: 'armory.example.com',
 *         })
 *         return { url: worker.url }
 *     })
 * )
 * ```
 */
export function uiKitWorker({
    resources,
    appDir,
    main = './dist/server/server.js',
    assets = './dist/client',
    use = {},
    domain,
    workersDev,
    placement,
    env = {},
}: {
    readonly resources: ResourcesDecl
    /** The app's folder (where its migrations are; `import.meta.dirname` in `alchemy.run.ts`). */
    readonly appDir: string
    readonly main?: string
    readonly assets?: string
    /** App-made D1 databases and R2 buckets, by binding name, used as-is. */
    readonly use?: Readonly<Record<string, UsedResource>>
    readonly domain?: Cloudflare.WorkerProps['domain']
    /** Serve on `workers.dev`. Defaults to `false` on `prod`, `true` elsewhere. */
    readonly workersDev?: boolean
    /**
     * Cloudflare Worker placement. Defaults to `{ mode: 'smart' }` when the
     * Worker binds any D1 database; pass `'none'` to omit `placement`, or a
     * `Cloudflare.WorkerPlacement` object to override.
     */
    readonly placement?: WorkerPlacementOption
    /** Extra bindings, merged with the kit's. A name clash fails. */
    readonly env?: Cloudflare.WorkerBindingProps
}) {
    return Effect.gen(function* () {
        const problems = resourceProblems(resources)
        if (problems.length === 0) {
            problems.push(...sessionsSchemaProblems({ appDir, resources }))
        }
        if (problems.length > 0) {
            throw new Error(`uiKitWorker: ${problems.join('; ')}`)
        }
        const stage = yield* Stage
        const production = stage === PRODUCTION_STAGE
        const reachable = workersDev ?? !production
        const kit = kitBindings(resources)
        // Only prod sends real mail: elsewhere the binding is absent.
        const senders = production ? Object.entries(resources.email ?? {}) : []
        for (const [name, decl] of senders) {
            kit[name] = yield* Cloudflare.Email.SendEmail(name, {
                allowedSenderAddresses: [senderAddress(decl)],
            })
        }
        const problem = optionProblem({
            resources,
            appDir,
            use,
            env,
            kit,
            stage,
            domain,
            workersDev: reachable,
        })
        if (problem !== undefined) throw new Error(problem)
        const migrations = assembleMigrations({ appDir, resources })
        const names = stageResourceNames({
            name: resources.name,
            d1: Object.keys(resources.d1 ?? {}),
            r2: Object.keys(resources.r2 ?? {}),
            stage,
        })
        const made: Record<string, UsedResource> = {}
        for (const binding of Object.keys(resources.d1 ?? {})) {
            if (Object.hasOwn(use, binding)) continue
            made[binding] = yield* Cloudflare.D1.Database(binding, {
                name: names.d1[binding] ?? binding,
                migrations: migrations[binding],
            }).pipe(Alchemy.RemovalPolicy.protect(production))
        }
        for (const binding of Object.keys(resources.r2 ?? {})) {
            if (Object.hasOwn(use, binding)) continue
            made[binding] = yield* Cloudflare.R2.Bucket(binding, {
                name: names.r2[binding] ?? binding,
                // A non-empty bucket refuses to be destroyed without it.
                forceDestroy: !production,
            }).pipe(Alchemy.RemovalPolicy.protect(production))
        }
        const resolvedPlacement = resolvePlacement({
            placement,
            resources,
            use,
        })
        const worker = yield* Cloudflare.Worker('Worker', {
            name: names.worker,
            main,
            assets,
            compatibility: {
                date: resources.compatibility.date,
                flags: [...resources.compatibility.flags],
            },
            workersDev: reachable,
            ...(domain === undefined ? {} : { domain }),
            ...(resolvedPlacement === undefined
                ? {}
                : { placement: resolvedPlacement }),
            ...(resources.readCache ? { cache: { enabled: true } } : {}),
            crons: cronsOf(resources),
            env: { ...env, ...kit, ...use, ...made },
        })
        return { worker, ...kit, ...made }
    })
}
