/**
 * Route params: the search param specs and their data-only decoder, the
 * path and search param types a route table derives, and the pure URL
 * matching helpers `route-table.ts` builds on. No Solid, no Effect, no DOM.
 */

// ---------------------------------------------------------------------------
// Search params: plain-data decoders (no functions, so they can live in a
// model as `init` flags and be cloned).
// ---------------------------------------------------------------------------

/** One of a fixed set of strings; anything else decodes as `fallback`. */
export interface OneOfParam<V extends string = string> {
    readonly kind: 'oneOf'
    readonly values: readonly V[]
    readonly fallback: V
}

/** Free text, trimmed and capped at `maxLength`; missing or empty decodes as `fallback`. */
export interface TextParam {
    readonly kind: 'text'
    readonly fallback: string
    readonly maxLength: number
}

/** An integer in `[min, max]`; anything else decodes as `fallback`. */
export interface IntParam {
    readonly kind: 'int'
    readonly fallback: number
    readonly min: number
    readonly max: number
}

export type SearchParamSpec = OneOfParam | TextParam | IntParam

/** Search params of a route, by name. */
export type SearchSpec = { readonly [name: string]: SearchParamSpec }

/** The decoded type of one search param spec. */
export type SearchParamValue<S> =
    S extends OneOfParam<infer V>
        ? V
        : S extends TextParam
          ? string
          : S extends IntParam
            ? number
            : never

/** Builders for search param specs (plain data). */
export const searchParam = {
    /**
     * @example
     * ```ts
     * searchParam.oneOf({ values: ["gear", "stats"], fallback: "gear" }) // ?tab=stats -> "stats"; ?tab=x -> "gear"
     * ```
     */
    oneOf: <const V extends string>({
        values,
        fallback,
    }: {
        readonly values: readonly V[]
        readonly fallback: NoInfer<V>
    }): OneOfParam<V> => ({
        kind: 'oneOf',
        values,
        fallback,
    }),
    /** Free text (a relative `next` path, a search box). */
    text: ({
        fallback = '',
        maxLength = 200,
    }: {
        readonly fallback?: string
        readonly maxLength?: number
    } = {}): TextParam => ({
        kind: 'text',
        fallback,
        maxLength,
    }),
    /** An integer (`?page=2`). */
    int: ({
        fallback,
        min = 0,
        max = Number.MAX_SAFE_INTEGER,
    }: {
        readonly fallback: number
        readonly min?: number
        readonly max?: number
    }): IntParam => ({
        kind: 'int',
        fallback,
        min,
        max,
    }),
} as const

// ---------------------------------------------------------------------------
// Path params: names come from the pattern (`/plans/:planId`).
// ---------------------------------------------------------------------------

/** Param names of a path pattern: `"/plans/:planId"` -> `"planId"`. */
export type ParamNames<P> = P extends `${string}:${infer Name}/${infer Rest}`
    ? Name | ParamNames<`/${Rest}`>
    : P extends `${string}:${infer Name}`
      ? Name
      : never

/** Decoded path params of a pattern (strings; `{}` for static paths and `NotFound`). */
export type ParamsOf<P> = { readonly [K in ParamNames<P>]: string }

/** Decoded search params of a route entry (`{}` when it declares none). */
export type SearchOf<E> = E extends { readonly search: infer S }
    ? { readonly [K in keyof S]: SearchParamValue<S[K]> }
    : Readonly<Record<never, never>>

// ---------------------------------------------------------------------------
// The table.
// ---------------------------------------------------------------------------

/** `pathname` + `search` of a URL or path (`/x?a=1`, `https://h/x?a=1`). */
export function splitUrl(url: string): {
    readonly pathname: string
    readonly query: string
} {
    const withoutHash = url.split('#')[0] ?? ''
    const noOrigin = withoutHash.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?]*/i, '')
    const at = noOrigin.indexOf('?')
    return at === -1
        ? { pathname: noOrigin, query: '' }
        : { pathname: noOrigin.slice(0, at), query: noOrigin.slice(at + 1) }
}

function decodeSegment(segment: string): string | undefined {
    try {
        const value = decodeURIComponent(segment)
        return value.length > 0 && !value.includes('/') ? value : undefined
    } catch {
        return undefined
    }
}

/**
 * Params of `pathname` against a route pattern (`/plans/:planId`), or
 * `undefined` when it does not match. Exported for the client navigation
 * runtime, which matches link targets against the `client` routes' patterns.
 *
 * @example
 * ```ts
 * matchPattern({ pattern: "/plans/:planId", pathname: "/plans/voltar-main" }); // { planId: "voltar-main" }
 * matchPattern({ pattern: "/plans/:planId", pathname: "/account" });           // undefined
 * ```
 */
export function matchPattern({
    pattern,
    pathname,
}: {
    readonly pattern: string
    readonly pathname: string
}): Readonly<Record<string, string>> | undefined {
    const want = pattern.split('/')
    const got = pathname.split('/')
    if (want.length !== got.length) return undefined
    const params: Record<string, string> = {}
    for (let i = 0; i < want.length; i += 1) {
        const w = want[i]!
        const g = got[i]!
        if (w.startsWith(':')) {
            const value = decodeSegment(g)
            if (value === undefined) return undefined
            params[w.slice(1)] = value
        } else if (w !== g) {
            return undefined
        }
    }
    return params
}

function decodeSearchParam(
    spec: SearchParamSpec,
    raw: string | null
): string | number {
    if (spec.kind === 'oneOf') {
        return raw !== null && (spec.values as readonly string[]).includes(raw)
            ? raw
            : spec.fallback
    }
    if (spec.kind === 'text') {
        const text = (raw ?? '').trim().slice(0, spec.maxLength)
        return text.length > 0 ? text : spec.fallback
    }
    if (raw === null || !/^-?\d+$/.test(raw.trim())) return spec.fallback
    const n = Number(raw.trim())
    return Number.isSafeInteger(n) && n >= spec.min && n <= spec.max
        ? n
        : spec.fallback
}

/**
 * Decodes search params with a spec; missing or invalid values get the
 * spec's fallback, unknown params are dropped.
 */
export function decodeSearch({
    spec,
    query,
}: {
    readonly spec: SearchSpec
    readonly query: string
}): Readonly<Record<string, string | number>> {
    const params = new URLSearchParams(query)
    const out: Record<string, string | number> = {}
    for (const name of Object.keys(spec))
        out[name] = decodeSearchParam(spec[name]!, params.get(name))
    return out
}

export const isStatic = (path: string): boolean => !path.includes(':')
