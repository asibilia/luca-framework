import { Context, Effect, Layer } from 'effect'

/*
 * Workers Cache purge. Workers Cache (`readCache: true` in the resource
 * declaration) sits in front of the Worker: a hit is served from the edge
 * without running it. What it may keep is decided by each response's
 * headers: every GET read declares a `ReadCachePolicy` (`read-cache.ts`)
 * and `runRead` (`createRunner`) turns it into headers. A shared read tags
 * its answer (`Cache-Tag`); a mutation that changes it awaits
 * `EdgeCache.purge(tags)` before it returns, so the kit's refetch after
 * `Ok` and every other visitor miss the stale entry.
 */

/** The slice of the Workers `ctx.cache` (Workers Cache purge API) the app uses. */
export interface WorkerCachePurge {
    purge(options: { readonly tags?: string[] }): Promise<{
        readonly success: boolean
        readonly errors: readonly unknown[]
    }>
}

function cacheOf(ctx: unknown): WorkerCachePurge | undefined {
    const cache = (ctx as { readonly cache?: unknown } | null | undefined)
        ?.cache
    return typeof (cache as WorkerCachePurge | undefined)?.purge === 'function'
        ? (cache as WorkerCachePurge)
        : undefined
}

interface EdgeCacheShape {
    /**
     * Purges every edge-cached answer carrying any of `tags`, and waits for
     * Cloudflare to accept it. Never fails the mutation: the write already
     * happened, so a failed purge is logged and the read's short TTL bounds
     * the staleness. A no-op where Workers Cache isn't on (`vite dev`, local
     * workerd without `ctx.cache`).
     */
    readonly purge: (tags: readonly string[]) => Effect.Effect<void>
}

/** Workers Cache purge for this request, provided per call from `locals.ctx` (like `Bindings`). */
export class EdgeCache extends Context.Service<EdgeCache, EdgeCacheShape>()(
    '@alecsibilia/ui-kit/server/EdgeCache'
) {
    static layer(ctx: unknown): Layer.Layer<EdgeCache> {
        return Layer.succeed(EdgeCache, EdgeCache.forCall(ctx))
    }

    /** The service value for one call. */
    static forCall(ctx: unknown): EdgeCacheShape {
        const cache = cacheOf(ctx)
        return {
            purge: (tags) =>
                cache === undefined || tags.length === 0
                    ? Effect.void
                    : Effect.promise(async () => {
                          try {
                              const result = await cache.purge({
                                  tags: [...tags],
                              })
                              if (!result.success) {
                                  console.warn(
                                      `[edge-cache] purge ${tags.join(',')} failed`,
                                      result.errors
                                  )
                              }
                          } catch (error) {
                              console.warn(
                                  `[edge-cache] purge ${tags.join(',')} threw`,
                                  error
                              )
                          }
                      }),
        }
    }
}
