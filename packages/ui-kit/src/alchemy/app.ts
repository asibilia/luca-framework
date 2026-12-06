import * as Cloudflare from '@alchemy.run/cloudflare'
import * as Alchemy from 'alchemy'
import { Stage } from 'alchemy'
import * as Effect from 'effect/Effect'

import { liveRoomsBindings } from './live-rooms.ts'
import { assembleMigrations } from './migrations.ts'
import { PRODUCTION_STAGE, stageResourceNames } from './stage.ts'
import { cronsOf, durableObjectsOf, rateLimitsOf } from './wrangler-config.ts'

import { resourceProblems, type ResourcesDecl } from '../logic/resources.ts'

/**
 * An app's whole Alchemy stack from its resource declaration
 * (`src/resources.ts`): every D1 database (the sessions database gets the
 * kit's `sessions` migration before the app's), R2 bucket, rate limit,
 * Durable Object namespace, the live rooms' bindings, the crons (with the
 * sessions cleanup) and Workers Cache, then one Worker with all of them in
 * its `env`. Stages: `prod` (bare names, resources protected from removal)
 * and `pr-<n>` previews (suffixed names, destroyed on close).
 *
 * Deploy (the deploy workflow only, never a package.json script):
 * `bun run build && bunx alchemy deploy --stage prod`. The Alchemy CLI runs
 * under Node: never `bunx --bun alchemy`.
 *
 * @example
 * ```ts
 * // alchemy.run.ts
 * import { uiKitApp } from '@alecsibilia/ui-kit/alchemy'
 * import { resources } from './src/resources.ts'
 *
 * export default uiKitApp({ resources, appDir: import.meta.dirname })
 * ```
 */
export function uiKitApp({
    resources,
    appDir,
    main = './dist/server/server.js',
    assets = './dist/client',
}: {
    readonly resources: ResourcesDecl
    /** The app's folder (where its migrations are; `import.meta.dirname` in `alchemy.run.ts`). */
    readonly appDir: string
    readonly main?: string
    readonly assets?: string
}) {
    const problems = resourceProblems(resources)
    if (problems.length > 0) {
        throw new Error(`uiKitApp: ${problems.join('; ')}`)
    }
    const migrations = assembleMigrations({ appDir, resources })
    return Alchemy.Stack(
        resources.name,
        { providers: Cloudflare.providers(), state: Cloudflare.state() },
        Effect.gen(function* () {
            const stage = yield* Stage
            const production = stage === PRODUCTION_STAGE
            const names = stageResourceNames({
                name: resources.name,
                d1: Object.keys(resources.d1 ?? {}),
                r2: Object.keys(resources.r2 ?? {}),
                stage,
            })
            const env: Cloudflare.WorkerBindingProps = {}
            for (const binding of Object.keys(resources.d1 ?? {})) {
                env[binding] = yield* Cloudflare.D1.Database(binding, {
                    name: names.d1[binding] ?? binding,
                    migrations: migrations[binding],
                }).pipe(Alchemy.RemovalPolicy.protect(production))
            }
            for (const binding of Object.keys(resources.r2 ?? {})) {
                env[binding] = yield* Cloudflare.R2.Bucket(binding, {
                    name: names.r2[binding] ?? binding,
                    // A non-empty bucket refuses to be destroyed without it.
                    forceDestroy: !production,
                }).pipe(Alchemy.RemovalPolicy.protect(production))
            }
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
            const worker = yield* Cloudflare.Worker('Worker', {
                name: names.worker,
                main,
                assets,
                compatibility: {
                    date: resources.compatibility.date,
                    flags: [...resources.compatibility.flags],
                },
                workersDev: true,
                ...(resources.readCache ? { cache: { enabled: true } } : {}),
                crons: cronsOf(resources),
                env,
            })
            return { url: worker.url }
        })
    )
}
