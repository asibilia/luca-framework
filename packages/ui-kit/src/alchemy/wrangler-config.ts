import { resourceNamePart } from '../logic/resource-names.ts'
import {
    DEFAULT_SESSIONS_CRON,
    type ResourcesDecl,
} from '../logic/resources.ts'

/**
 * The local workerd config (`wrangler.json` for `wrangler dev`, `vite dev`'s
 * platform proxy and the dev Durable Object Worker), made from the same
 * resource declaration Alchemy deploys. Never used to deploy. Pure data:
 * the Vite plugin and `ui-kit preview` write it to `.ui-kit/`.
 */

/** A wrangler config (the fields the kit writes). */
export interface WranglerConfig {
    readonly name: string
    readonly main: string
    readonly compatibility_date: string
    readonly compatibility_flags: readonly string[]
    readonly assets?: { readonly directory: string }
    readonly cache?: { readonly enabled: boolean }
    readonly d1_databases?: readonly {
        readonly binding: string
        readonly database_name: string
        readonly database_id: string
        readonly migrations_dir: string
    }[]
    readonly r2_buckets?: readonly {
        readonly binding: string
        readonly bucket_name: string
    }[]
    readonly ratelimits?: readonly {
        readonly name: string
        readonly namespace_id: string
        readonly simple: { readonly limit: number; readonly period: number }
    }[]
    readonly durable_objects?: {
        readonly bindings: readonly {
            readonly name: string
            readonly class_name: string
        }[]
    }
    readonly migrations?: readonly {
        readonly tag: string
        readonly new_sqlite_classes: readonly string[]
    }[]
    readonly triggers?: { readonly crons: readonly string[] }
}

/** Every Durable Object binding a declaration gives: `[binding, class, migration tag]`. */
export function durableObjectsOf(
    resources: ResourcesDecl
): [string, string, string][] {
    const out: [string, string, string][] = Object.entries(
        resources.durableObjects ?? {}
    ).map(([binding, decl]) => [binding, decl.className, decl.migrationTag])
    const rooms = resources.liveRooms?.durableObject
    if (rooms) out.push([rooms.binding, rooms.className, rooms.migrationTag])
    return out
}

/** Every rate limit a declaration gives (its own and the live rooms' connect limit). */
export function rateLimitsOf(
    resources: ResourcesDecl
): [string, { namespaceId: string; limit: number; period: 10 | 60 }][] {
    const out: [
        string,
        { namespaceId: string; limit: number; period: 10 | 60 },
    ][] = Object.entries(resources.rateLimits ?? {}).map(([name, decl]) => [
        name,
        decl,
    ])
    const connect = resources.liveRooms?.connectLimit
    if (connect) out.push([connect.binding, connect])
    return out
}

/** Every cron the Worker runs: the app's own, plus the sessions cleanup. */
export function cronsOf(resources: ResourcesDecl): string[] {
    const crons = [...(resources.crons ?? [])]
    if (resources.sessions) {
        const cron = resources.sessions.cron ?? DEFAULT_SESSIONS_CRON
        if (!crons.includes(cron)) crons.push(cron)
    }
    return crons
}

/** A fixed local database id per binding (local D1 only needs it to be stable). */
function localDatabaseId(index: number): string {
    return `00000000-0000-0000-0000-${String(index).padStart(12, '0')}`
}

/**
 * The local wrangler config for a declaration.
 *
 * @param main - the Worker module, relative to where the config is written
 * @param assets - the static assets folder, relative likewise (none for a side Worker)
 * @param migrations - each D1 binding's migrations folder, relative likewise
 */
export function wranglerConfig({
    resources,
    name,
    main,
    assets,
    migrations,
    crons = true,
}: {
    resources: ResourcesDecl
    name: string
    main: string
    assets?: string
    migrations: Readonly<Record<string, string>>
    crons?: boolean
}): WranglerConfig {
    const objects = durableObjectsOf(resources)
    const limits = rateLimitsOf(resources)
    const cronList = crons ? cronsOf(resources) : []
    return {
        name,
        main,
        compatibility_date: resources.compatibility.date,
        compatibility_flags: [...resources.compatibility.flags],
        ...(assets === undefined ? {} : { assets: { directory: assets } }),
        ...(resources.readCache ? { cache: { enabled: true } } : {}),
        d1_databases: Object.keys(resources.d1 ?? {}).map((binding, i) => ({
            binding,
            database_name: `${resources.name}-${resourceNamePart(binding)}-local`,
            database_id: localDatabaseId(i),
            migrations_dir: migrations[binding] ?? 'migrations',
        })),
        r2_buckets: Object.keys(resources.r2 ?? {}).map((binding) => ({
            binding,
            bucket_name: `${resources.name}-${resourceNamePart(binding)}-local`,
        })),
        ratelimits: limits.map(([limitName, decl]) => ({
            name: limitName,
            namespace_id: decl.namespaceId,
            simple: { limit: decl.limit, period: decl.period },
        })),
        durable_objects: {
            bindings: objects.map(([binding, className]) => ({
                name: binding,
                class_name: className,
            })),
        },
        migrations: [...objects]
            .sort((a, b) => a[2].localeCompare(b[2]))
            .map(([, className, tag]) => ({
                tag,
                new_sqlite_classes: [className],
            })),
        ...(cronList.length > 0 ? { triggers: { crons: cronList } } : {}),
    }
}
