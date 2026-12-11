import * as Cloudflare from '@alchemy.run/cloudflare'
import * as Alchemy from 'alchemy'
import { Stage } from 'alchemy'
import * as Effect from 'effect/Effect'

import { sessionsSchemaProblems } from './migrations.ts'
import { PRODUCTION_STAGE } from './stage.ts'
import { uiKitWorker, type WorkerPlacementOption } from './worker.ts'

import { resourceProblems, type ResourcesDecl } from '../logic/resources.ts'

/**
 * An app's whole Alchemy stack from its resource declaration
 * (`src/resources.ts`): a stack holding only the kit's Worker, made by
 * `uiKitWorker` (every D1 database, the sessions database with the kit's
 * `sessions` migration first, R2 bucket, rate limit, Durable Object
 * namespace, live rooms, crons and Workers Cache), on `pr-<n>` preview
 * stages (suffixed names, destroyed on close). An app that deploys `prod`,
 * needs other Workers, its own D1/R2 or a custom domain owns its stack and
 * calls `uiKitWorker` itself.
 *
 * `uiKitApp` takes no `domain` or `workersDev`, and `workers.dev` is off on
 * `prod`, so it deploys PR previews only (`--stage pr-<n>`): a `prod` deploy
 * fails at once, saying so. To deploy `prod`, own the stack and call
 * `uiKitWorker` with `domain` (or `workersDev: true`). Deploys run from the
 * deploy workflow only, never a package.json script, and the Alchemy CLI
 * runs under Node: never `bunx --bun alchemy`.
 *
 * @example
 * ```ts
 * // alchemy.run.ts (PR previews: `bunx alchemy deploy --stage pr-<n>`)
 * import { uiKitApp } from '@alecsibilia/ui-kit/alchemy'
 * import { resources } from './src/resources.ts'
 *
 * export default uiKitApp({ resources, appDir: import.meta.dirname })
 * ```
 */
export function uiKitApp({
    resources,
    appDir,
    main,
    assets,
    placement,
}: {
    readonly resources: ResourcesDecl
    /** The app's folder (where its migrations are; `import.meta.dirname` in `alchemy.run.ts`). */
    readonly appDir: string
    readonly main?: string
    readonly assets?: string
    /** Worker placement passed through to `uiKitWorker`. */
    readonly placement?: WorkerPlacementOption
}) {
    const problems = resourceProblems(resources)
    if (problems.length === 0) {
        problems.push(...sessionsSchemaProblems({ appDir, resources }))
    }
    if (problems.length > 0) {
        throw new Error(`uiKitApp: ${problems.join('; ')}`)
    }
    return Alchemy.Stack(
        resources.name,
        { providers: Cloudflare.providers(), state: Cloudflare.state() },
        Effect.gen(function* () {
            if ((yield* Stage) === PRODUCTION_STAGE) {
                throw new Error(
                    'uiKitApp deploys PR previews only (--stage pr-<n>). To deploy prod, own the Alchemy.Stack and call uiKitWorker with domain (or workersDev: true).'
                )
            }
            const { worker } = yield* uiKitWorker({
                resources,
                appDir,
                main,
                assets,
                placement,
            })
            return { url: worker.url }
        })
    )
}
