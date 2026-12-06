/**
 * Head and meta as data: what a route (or a page, once its data is in)
 * says about itself to browsers, search engines, link previews and agents.
 * Pure and import-free, so `routes.ts` (read by the Worker, the prerender
 * and sitemap scripts and the router) and tests can use it. The kit's
 * `<RoutePage>` and `<Head>` turn a {@link HeadSpec} into Solid 2's
 * `useHead` tags (`headTagsFor`), which Solid splices into the SSR /
 * prerendered `<head>` and keeps up to date on client navigation.
 *
 * One spec gives: `<title>` (through the site's title template), the meta
 * description, an absolute canonical URL, robots, Open Graph and Twitter
 * card tags, `hreflang` alternates and JSON-LD data blocks.
 *
 * @example
 * ```ts
 * const site: SiteHead = {
 *   name: "Forever Turbo",
 *   origin: "https://foreverturbo.com",
 *   lang: "en",
 *   locale: "en_US",
 *   titleTemplate: "%s · Forever Turbo",
 *   description: "Gear planning for Forever.",
 * };
 * headTagsFor({ spec: { title: "Plans", description: "Every saved plan." }, site, path: "/plans" });
 * // [{ tag: "title", props: { children: "Plans · Forever Turbo" } },
 * //  { tag: "meta", props: { name: "description", content: "Every saved plan." } },
 * //  { tag: "link", key: "canonical", props: { rel: "canonical", href: "https://foreverturbo.com/plans" } }, ...]
 * ```
 */

/** A JSON value (JSON-LD documents are plain JSON). */
export type JsonValue =
    | string
    | number
    | boolean
    | null
    | readonly JsonValue[]
    | { readonly [key: string]: JsonValue }

/** One JSON-LD document (`@context` defaults to `https://schema.org`). */
export type JsonLd = { readonly '@type': string | readonly string[] } & {
    readonly [key: string]: JsonValue
}

/** `robots` meta values the kit allows (absent: indexable, the default). */
export type RobotsDirective = 'noindex' | 'noindex, nofollow' | 'nofollow'

/** One language alternate (`<link rel="alternate" hreflang>`); `x-default` for the fallback. */
export interface HeadAlternate {
    readonly hreflang: string
    /** A path on this site (`/fr/plans`) or an absolute URL. */
    readonly href: string
}

/**
 * What one page says about itself. `title` and `description` are required
 * (lint: `ui-kit/route-head-required` for public routes); the rest is optional.
 */
export interface HeadSpec {
    /** The page's own title; the site's `titleTemplate` wraps it (`%s · Site`). */
    readonly title: string
    /** One or two sentences, shown under the title in search results and link previews. */
    readonly description: string
    /**
     * The canonical URL: a path on this site or an absolute URL. Default: the
     * route's path with its params and without search params.
     */
    readonly canonical?: string
    /** Leave out for indexable pages. */
    readonly robots?: RobotsDirective
    /** Open Graph `og:type` (default `website`). */
    readonly ogType?: 'website' | 'article' | 'profile'
    /** A share image (path or absolute URL; default: the site's). */
    readonly image?: string
    readonly imageAlt?: string
    /** Language alternates (each page lists all of them, itself included). */
    readonly alternates?: readonly HeadAlternate[]
    /** Structured data, emitted as `<script type="application/ld+json">` data blocks. */
    readonly jsonLd?: readonly JsonLd[]
}

/** Site-wide head defaults, declared once by the app (`src/site.ts`). */
export interface SiteHead {
    /** The site's name (`og:site_name`, and the title of a route without its own). */
    readonly name: string
    /** The production origin, no trailing slash: canonical and Open Graph URLs are absolute. */
    readonly origin: string
    /** `<html lang>` (`en`). */
    readonly lang: string
    /** `og:locale` (`en_US`). */
    readonly locale: string
    /** How a page title is shown: `%s` is the page's title (`"%s · Forever Turbo"`). */
    readonly titleTemplate: string
    /** The description of a route that declares none (auth-only pages). */
    readonly description: string
    /** Default share image (path or absolute URL). */
    readonly image?: string
    /** `twitter:site` (`@handle`). */
    readonly twitterSite?: string
}

/**
 * A route's head: a spec, or a pure function of the route's decoded params
 * and search (`/plans/:planId` → a title naming the plan id). Data that
 * only the page's queries know (a plan's character name) goes through the
 * kit's `<Head>` inside the page instead.
 */
export type RouteHead =
    | HeadSpec
    | ((route: {
          readonly params: Readonly<Record<string, string>>
          readonly search: Readonly<Record<string, string | number>>
      }) => HeadSpec)

/**
 * A head tag in Solid 2's `useHead` shape (`@solidjs/web` `HeadTag`),
 * declared here so this module stays import-free.
 */
export interface HeadTagData {
    readonly tag: 'title' | 'meta' | 'link' | 'script'
    readonly props: Readonly<Record<string, string>>
    readonly key?: string
}

/** `path` or URL → absolute URL on `origin`. */
export function absoluteUrl({
    origin,
    pathOrUrl,
}: {
    readonly origin: string
    readonly pathOrUrl: string
}): string {
    return new URL(pathOrUrl, `${origin}/`).href
}

/** The page title through the site's template (the site's own name is not repeated). */
export function pageTitle({
    site,
    title,
}: {
    readonly site: SiteHead
    readonly title: string
}): string {
    return title === site.name ? title : site.titleTemplate.replace('%s', title)
}

/** A route's spec: the table's `head` (called with the route), or the site's defaults. */
export function resolveRouteHead({
    head,
    route,
    site,
}: {
    readonly head: RouteHead | undefined
    readonly route: Parameters<
        Extract<RouteHead, (route: never) => HeadSpec>
    >[0]
    readonly site: SiteHead
}): HeadSpec {
    if (head === undefined)
        return { title: site.name, description: site.description }
    return typeof head === 'function' ? head(route) : head
}

/**
 * The JSON text of a JSON-LD data block. Solid escapes `<` in JSON script
 * bodies (`<`), so a value can't close the `<script>` element.
 */
export function jsonLdText(doc: JsonLd): string {
    return JSON.stringify(
        '@context' in doc ? doc : { '@context': 'https://schema.org', ...doc }
    )
}

/**
 * The `useHead` tags for one page. Keys are stable per kind, so a page's
 * `<Head>` (registered after its route's) replaces the route's values tag
 * by tag, and a client navigation replaces the old page's tags.
 *
 * @param spec - the page's head
 * @param site - the site defaults
 * @param path - the page's own path, for the default canonical and `og:url`;
 *   `undefined` (a page's `<Head>`) leaves them to the route's head unless
 *   the spec names a `canonical`
 */
export function headTagsFor({
    spec,
    site,
    path,
}: {
    readonly spec: HeadSpec
    readonly site: SiteHead
    readonly path: string | undefined
}): HeadTagData[] {
    const title = pageTitle({ site, title: spec.title })
    const canonical = spec.canonical ?? path
    const url =
        canonical === undefined
            ? undefined
            : absoluteUrl({ origin: site.origin, pathOrUrl: canonical })
    const image = spec.image ?? site.image
    const meta = (
        attr: 'name' | 'property',
        name: string,
        content: string
    ): HeadTagData => ({
        tag: 'meta',
        props: { [attr]: name, content },
    })
    const tags: HeadTagData[] = [
        { tag: 'title', props: { children: title } },
        meta('name', 'description', spec.description),
        meta('name', 'robots', spec.robots ?? 'index, follow'),
        meta('property', 'og:type', spec.ogType ?? 'website'),
        meta('property', 'og:site_name', site.name),
        meta('property', 'og:locale', site.locale),
        meta('property', 'og:title', title),
        meta('property', 'og:description', spec.description),
        meta(
            'name',
            'twitter:card',
            image === undefined ? 'summary' : 'summary_large_image'
        ),
        meta('name', 'twitter:title', title),
        meta('name', 'twitter:description', spec.description),
    ]
    if (url !== undefined) {
        tags.push(
            {
                tag: 'link',
                key: 'canonical',
                props: { rel: 'canonical', href: url },
            },
            meta('property', 'og:url', url)
        )
    }
    if (image !== undefined) {
        const imageUrl = absoluteUrl({ origin: site.origin, pathOrUrl: image })
        tags.push(
            meta('property', 'og:image', imageUrl),
            meta('name', 'twitter:image', imageUrl)
        )
        if (spec.imageAlt !== undefined) {
            tags.push(
                meta('property', 'og:image:alt', spec.imageAlt),
                meta('name', 'twitter:image:alt', spec.imageAlt)
            )
        }
    }
    if (site.twitterSite !== undefined)
        tags.push(meta('name', 'twitter:site', site.twitterSite))
    for (const alt of spec.alternates ?? []) {
        tags.push({
            tag: 'link',
            key: `alternate:${alt.hreflang}`,
            props: {
                rel: 'alternate',
                hreflang: alt.hreflang,
                href: absoluteUrl({ origin: site.origin, pathOrUrl: alt.href }),
            },
        })
    }
    ;(spec.jsonLd ?? []).forEach((doc, i) => {
        tags.push({
            tag: 'script',
            key: `jsonld:${i}`,
            props: { type: 'application/ld+json', children: jsonLdText(doc) },
        })
    })
    return tags
}

/**
 * Fills a route pattern's `:params` (percent-encoded): the page's own path
 * for the default canonical. Search params are left out (a tab is the same
 * page).
 *
 * @example
 * ```ts
 * fillPath({ pattern: "/plans/:planId", params: { planId: "voltar main" } }); // "/plans/voltar%20main"
 * ```
 */
export function fillPath({
    pattern,
    params,
}: {
    readonly pattern: string
    readonly params: Readonly<Record<string, string>>
}): string {
    return pattern
        .split('/')
        .map((segment) =>
            segment.startsWith(':')
                ? encodeURIComponent(params[segment.slice(1)] ?? '')
                : segment
        )
        .join('/')
}
