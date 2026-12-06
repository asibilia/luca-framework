import { useHead, type HeadTag } from '@solidjs/web'
import type { Element as SolidElement } from 'solid-js'

import { useSite } from './app-scope.ts'

import {
    fillPath,
    headTagsFor,
    resolveRouteHead,
    type HeadSpec,
    type RouteHead,
    type SiteHead,
} from '../logic/head.ts'
import { normalizePathname } from '../logic/path.ts'

/** Used when an app has no `<AppScope site>` (tests, probes): a title and nothing absolute that lies. */
const FALLBACK_SITE: SiteHead = {
    name: 'App',
    origin: 'http://localhost',
    lang: 'en',
    locale: 'en_US',
    titleTemplate: '%s',
    description: '',
}

function siteHead(): SiteHead {
    return useSite()?.head ?? FALLBACK_SITE
}

/**
 * The current route's head (rendered by `createRoutePages` next to each
 * page). Solid's `useHead` puts the tags in the SSR / prerendered `<head>`
 * and, in the browser, replaces them when the route (or its params)
 * changes; the getter only reads plain data (no reactive owners), as
 * `useHead` requires for hydration.
 */
export function RouteHeadTags(props: {
    readonly path: string | null
    readonly head: RouteHead | undefined
    readonly route: {
        readonly params: Readonly<Record<string, string>>
        readonly search: Readonly<Record<string, string | number>>
    }
}): SolidElement {
    const site = siteHead()
    useHead(
        () =>
            headTagsFor({
                spec: resolveRouteHead({
                    head: props.head,
                    route: props.route,
                    site,
                }),
                site,
                path:
                    props.path === null
                        ? undefined
                        : fillPath({
                              pattern: normalizePathname(props.path),
                              params: props.route.params,
                          }),
            }) as HeadTag[]
    )
    return undefined
}

/**
 * A page's head from its data, inside the page (typically in a `<Query ok>`):
 * registered after the route's head, so its title, description, image and
 * JSON-LD win tag by tag; canonical stays the route's unless `head.canonical`
 * is given. Build the spec in a `.model.ts` selector.
 *
 * @example
 * ```tsx
 * <Query query={plannerQueries.plan} input={id} ok={(plan) => <Head head={planHead(props.route, plan)} />} />
 * ```
 */
export function Head(props: { readonly head: HeadSpec }): SolidElement {
    const site = siteHead()
    useHead(
        () =>
            headTagsFor({
                spec: props.head,
                site,
                path: undefined,
            }) as HeadTag[]
    )
    return undefined
}
