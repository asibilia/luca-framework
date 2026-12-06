import { navigate, type NavigateCommand } from './kit-commands.ts'
import {
    compiledListens,
    type CompiledListener,
    type Listens,
} from './listen.ts'
import type { AnyQueryRegistry, QueryDef, RegistryIdOf } from './query-def.ts'
import { queryIdOf } from './query-key.ts'
import { matchTag, type Tagged } from './result.ts'
import {
    hrefFor,
    matchRoute,
    sameRoute,
    type PathRouteOf,
    type PathTagOf,
    type RouteOf,
    type RoutePaths,
} from './route-table.ts'

/**
 * The kit's route model: navigation and the client half of the auth guard,
 * as a pure Elm-style `update` an app's shell model delegates to.
 * Import-free (no Solid, no DOM), so a `.model.ts` can use it.
 *
 * - `Navigated` (a link) switches the route and returns the kit `Navigate`
 *   Command; `UrlChanged` (Back / Forward, or a `Navigate` from another
 *   model) decodes the URL with the table's matcher.
 * - Auth is driven by the route table: a route with `auth: "required"`
 *   while the visitor is known to be anonymous becomes the sign-in route
 *   with `?next=` the page (the same URL the Worker's 303 sends). Signing
 *   out (or any read failing `Unauthorized`) on a protected page goes to
 *   sign-in; signing in on the sign-in page goes on to `next`, if it is a
 *   page of the table (never another origin), else to `auth.home`.
 * - Who is looking arrives as `ViewerSeen`, from the one viewer query the
 *   app names in `routerListens`, plus every read that fails `Unauthorized`.
 *
 * The app keeps only what is its own (nav links, extra shell state) and
 * names its sign-in route once (`RouterAuth`), as plain `init` data: a
 * `.model.ts` cannot import the route table at runtime.
 *
 * @example
 * ```ts
 * // routes.ts
 * export const routeAuth = { signIn: "SignIn", nextParam: "next", home: "Account" } as const;
 * // route.model.ts
 * export const initRouteModel = (paths: AppPaths, url: string) => initRouter({ paths, auth: routeAuth, url });
 * export const updateRoute = (m: RouteModel, msg: RouteMsg) => updateRouter<AppRoutes, RouteModel>(m, msg);
 * export const routeListens = routerListens<AppRoutes, typeof accountQueries>("account")(
 *   "viewer", (viewer) => viewer._tag === "SignedIn");
 * ```
 */

/** Who is looking, as far as the browser knows. `Unknown` until the viewer query lands. */
export const Who = {
    Unknown: 'Unknown',
    Anonymous: 'Anonymous',
    SignedIn: 'SignedIn',
} as const
export type Who = (typeof Who)[keyof typeof Who]

/**
 * The app's sign-in route, named once. Its `nextParam` must be a text
 * search param of that route (`searchParam.text()`).
 */
export interface RouterAuth<T> {
    /** Where `auth: "required"` routes send an anonymous visitor. */
    readonly signIn: PathTagOf<T>
    /** The sign-in route's search param holding where to go after (`"next"`). */
    readonly nextParam: string
    /** Where to go after sign-in when `next` is missing or not a page of the table. */
    readonly home: PathTagOf<T>
}

export interface RouterModel<T> {
    readonly route: RouteOf<T>
    readonly paths: RoutePaths<T>
    readonly auth: RouterAuth<T>
    readonly who: Who
}

export type RouterMsg<T> =
    | { readonly _tag: 'Navigated'; readonly to: PathRouteOf<T> }
    | { readonly _tag: 'UrlChanged'; readonly url: string }
    | { readonly _tag: 'ViewerSeen'; readonly who: Who }

/** The Message for a URL change (wire as `createModel({ urlChanged: routerUrlChanged })`). */
export function routerUrlChanged(url: string): {
    readonly _tag: 'UrlChanged'
    readonly url: string
} {
    return { _tag: 'UrlChanged', url }
}

/**
 * The route model's starting state: the route of `url` (the request URL
 * during SSR, `location` in the browser), visitor `Unknown`.
 */
export function initRouter<T>({
    paths,
    auth,
    url,
}: {
    readonly paths: RoutePaths<T>
    readonly auth: RouterAuth<T>
    readonly url: string
}): RouterModel<T> {
    return {
        route: matchRoute({ table: paths, url }),
        paths,
        auth,
        who: Who.Unknown,
    }
}

type AnyRoute = {
    readonly _tag: string
    readonly params: object
    readonly search: object
}

/** A route value for a tag with no params and the given search. */
function routeOf<T>(
    tag: PathTagOf<T>,
    search: Readonly<Record<string, string>>
): PathRouteOf<T> {
    return { _tag: tag, params: {}, search } as unknown as PathRouteOf<T>
}

/**
 * The sign-in route that comes back to `route` (to `auth.home` from the
 * sign-in page itself or an unknown page).
 *
 * @example
 * ```ts
 * hrefFor({ table: paths, route: signInRouteFor({ model, route: model.route }) }); // "/sign-in?next=%2Fplans%2Fx"
 * ```
 */
export function signInRouteFor<T>({
    model,
    route,
}: {
    readonly model: RouterModel<T>
    readonly route: RouteOf<T>
}): PathRouteOf<T> {
    const value = route as unknown as AnyRoute
    const back =
        value._tag === 'NotFound' || value._tag === model.auth.signIn
            ? routeOf<T>(model.auth.home, {})
            : (route as PathRouteOf<T>)
    return routeOf<T>(model.auth.signIn, {
        [model.auth.nextParam]: hrefFor({ table: model.paths, route: back }),
    })
}

/**
 * Where to go after signing in: `next` when it is a page of the table
 * (a local path, not the sign-in page, not `NotFound`), else `auth.home`.
 * Also what a no-JS sign-in form posts as `_next`.
 *
 * @example
 * ```ts
 * afterSignIn({ paths, auth, next: "/plans/x?tab=stats" }); // the PlanDetail route
 * afterSignIn({ paths, auth, next: "//evil.example/x" });   // the home route
 * ```
 */
export function afterSignIn<T>({
    paths,
    auth,
    next,
}: {
    readonly paths: RoutePaths<T>
    readonly auth: RouterAuth<T>
    readonly next: string
}): PathRouteOf<T> {
    const local =
        next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')
    const target = local
        ? (matchRoute({ table: paths, url: next }) as unknown as AnyRoute)
        : undefined
    if (!target || target._tag === 'NotFound' || target._tag === auth.signIn) {
        return routeOf<T>(auth.home, {})
    }
    return target as unknown as PathRouteOf<T>
}

/** The `next` of a sign-in route (empty when the route is not the sign-in route). */
function nextOf<T>(model: RouterModel<T>, route: RouteOf<T>): string {
    const value = route as unknown as AnyRoute & {
        readonly search: Readonly<Record<string, unknown>>
    }
    if (value._tag !== model.auth.signIn) return ''
    const next = value.search[model.auth.nextParam]
    return typeof next === 'string' ? next : ''
}

/** `route`, or the sign-in route when it is `auth: "required"` and the visitor is anonymous. */
function guarded<T>(model: RouterModel<T>, route: RouteOf<T>): RouteOf<T> {
    const tag = (route as unknown as AnyRoute)._tag
    if (tag === 'NotFound' || model.who !== Who.Anonymous) return route
    const spec = (
        model.paths as unknown as Record<string, { readonly auth: string }>
    )[tag]
    if (spec?.auth !== 'required') return route
    return signInRouteFor({ model, route }) as RouteOf<T>
}

/**
 * The route model's `update`. Generic over the app's model (`M` may add
 * its own fields, which are kept); returns only kit `Navigate` Commands.
 *
 * @example
 * ```ts
 * updateRouter<AppRoutes, RouteModel>(model, { _tag: "Navigated", to: to.account() });
 * // anonymous: [{ ...model, route: SignIn }, [{ _tag: "Navigate", href: "/sign-in?next=%2Faccount" }]]
 * ```
 */
export function updateRouter<T, M extends RouterModel<T> = RouterModel<T>>(
    model: M,
    msg: RouterMsg<T>
): readonly [M, readonly NavigateCommand[]] {
    const href = (route: RouteOf<T>): string =>
        hrefFor({ table: model.paths, route: route as PathRouteOf<T> })
    return matchTag(
        msg as RouterMsg<T> & Tagged,
        {
            Navigated: ({
                to,
            }: {
                readonly to: PathRouteOf<T>
            }): readonly [M, readonly NavigateCommand[]] => {
                const target = guarded(model, to as RouteOf<T>)
                if (
                    sameRoute({ table: model.paths, a: model.route, b: target })
                )
                    return [model, []]
                return [
                    { ...model, route: target },
                    [navigate({ href: href(target) })],
                ]
            },
            UrlChanged: ({
                url,
            }: {
                readonly url: string
            }): readonly [M, readonly NavigateCommand[]] => {
                const route = matchRoute({ table: model.paths, url })
                const target = guarded(model, route)
                const redirect =
                    target === route
                        ? []
                        : [navigate({ href: href(target), replace: true })]
                if (
                    sameRoute({ table: model.paths, a: model.route, b: target })
                )
                    return [model, redirect]
                return [{ ...model, route: target }, redirect]
            },
            ViewerSeen: ({
                who,
            }: {
                readonly who: Who
            }): readonly [M, readonly NavigateCommand[]] => {
                if (who === Who.Unknown || who === model.who) return [model, []]
                const next: M = { ...model, who }
                // Signed out (or the session ended) on a protected page: to sign-in.
                const target = guarded(next, model.route)
                if (target !== model.route) {
                    return [
                        { ...next, route: target },
                        [navigate({ href: href(target), replace: true })],
                    ]
                }
                // Signed in on the sign-in page: on to where the visitor was headed.
                if (
                    who === Who.SignedIn &&
                    (model.route as unknown as AnyRoute)._tag ===
                        model.auth.signIn
                ) {
                    const after = afterSignIn({
                        paths: model.paths,
                        auth: model.auth,
                        next: nextOf(model, model.route),
                    })
                    return [
                        { ...next, route: after as RouteOf<T> },
                        [
                            navigate({
                                href: href(after as RouteOf<T>),
                                replace: true,
                            }),
                        ],
                    ]
                }
                return [next, []]
            },
        } as never
    ) as readonly [M, readonly NavigateCommand[]]
}

/** The value type of query `K` in registry `R`. */
type QueryValue<R extends AnyQueryRegistry, K extends keyof R> =
    R[K] extends QueryDef<any, infer V, any> ? V : never

/**
 * The route model's `listens`: the app names its viewer query once and
 * says when its value means signed in; every read that fails
 * `Unauthorized` (the session ended) also means anonymous. Delivered in
 * the browser after hydration, like every `listen`.
 *
 * Curried like `listen`: the table and registry types are explicit, then
 * the viewer query's name and a predicate on its (typed) value.
 *
 * @param registry - The viewer query's registry id (`import type` the registry).
 * @returns `({ query, signedIn }) => Listens`: the viewer query's name in that
 *   registry, and whether a viewer value is a signed-in visitor.
 *
 * @example
 * ```ts
 * export const routeListens = routerListens<AppRoutes, typeof accountQueries>("account")({
 *   query: "viewer",
 *   signedIn: (viewer) => viewer._tag === "SignedIn",
 * });
 * ```
 */
export function routerListens<T, R extends AnyQueryRegistry>(
    registry: RegistryIdOf<R>
): <K extends keyof R & string>(args: {
    readonly query: K
    readonly signedIn: (value: QueryValue<R, K>) => boolean
}) => Listens<RouterMsg<T>> {
    return ({ query, signedIn }) => {
        const seen = (who: Who): RouterMsg<T> => ({ _tag: 'ViewerSeen', who })
        const viewer: CompiledListener<RouterMsg<T>> = {
            succeeded: (value) =>
                seen(
                    signedIn(value as QueryValue<R, typeof query>)
                        ? Who.SignedIn
                        : Who.Anonymous
                ),
            inputKey: undefined,
        }
        return compiledListens(
            new Map([[queryIdOf({ registry, name: query }), viewer]]),
            (error) =>
                error._tag === 'Unauthorized' ? seen(Who.Anonymous) : undefined
        )
    }
}
