import { isServer, renderToStream, ssr } from '@solidjs/web'
/**
 * A route page's CSS on the SERVER build of Solid (`bun <this file>`);
 * `route-pages-css.test.ts` asserts on the JSON it prints. Renders a
 * route table's page inside `<NoHydration>` (as `AppScope` does) in a
 * whole document, with a manifest that knows the page module's CSS, the
 * way `vite dev`'s dev manifest and a build's client manifest do. The
 * page module carries `$$moduleUrl`, which the Solid plugin appends to
 * every SSR module of the app.
 */
import { createComponent, NoHydration } from 'solid-js'

import { createRoutePages } from './route-pages.ts'

import { lazyPage } from '../logic/route-table.ts'

const PAGE_KEY = 'src/pages/card-page.tsx'
const PAGE_CSS = '/src/components/card.component.css'

const routes = {
    Card: {
        path: '/card',
        render: 'ssr',
        page: lazyPage(async () => ({
            default: () => 'the card page',
            $$moduleUrl: PAGE_KEY,
        })),
    },
    NotFound: {
        path: null,
        render: 'ssr',
        page: lazyPage(async () => ({ default: () => 'not found' })),
    },
} as const

const asked: string[] = []
/** The manifest as a function: Solid calls it with a lazy module's key. */
function manifest(key: string) {
    asked.push(key)
    return key === PAGE_KEY ? { js: [`/${PAGE_KEY}`], css: [PAGE_CSS] } : null
}

function App() {
    const RoutePage = createRoutePages(routes)
    return ssr(
        ['<html><head><title>t</title></head><body>', '</body></html>'],
        createComponent(NoHydration, {
            get children() {
                return createComponent(RoutePage, {
                    route: { _tag: 'Card' } as const,
                    paths: {},
                    sendNav: () => undefined,
                })
            },
        })
    )
}

const html = await Promise.resolve(
    renderToStream(() => createComponent(App, {}), {
        manifest,
    } as never) as unknown as PromiseLike<string>
)
const head = html.slice(0, html.indexOf('</head>'))

console.log(
    JSON.stringify({
        build: isServer ? 'server' : 'client',
        asked,
        page: html.includes('the card page'),
        cssInHead: head.includes(PAGE_CSS),
        head,
    })
)
