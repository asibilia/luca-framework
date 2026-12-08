import {
    createRequestEvent,
    renderToStream,
    renderToString,
    type JSX,
} from '@solidjs/web'
import { provideRequestEvent } from '@solidjs/web/storage'
import { describe, expect, it } from 'bun:test'

import { currentUrl } from './router.ts'

import { routes } from '../../testing/worker-fixture-app.ts'
import { formIdle } from '../logic/form-state.ts'
import { createMutationRegistry } from '../logic/mutation-def.ts'
import { CLIENT_NAV_DATA_TYPE } from '../logic/navigation-data.ts'
import { NOT_FOUND_PAGE_LOCAL } from '../logic/path.ts'
import { matchRoute, routePathsOf } from '../logic/route-table.ts'
import type { RouteTable } from '../logic/route-table.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../test/solid-preload.ts')
const { DocumentShell } = await import('../ui/index.ts')
const { PageNavigation } = await import('./navigation-head.tsx')
const { Form } = await import('./form.tsx')

const table = routePathsOf(routes)
const ACCOUNT = 'http://127.0.0.1:4849/account?tab=x'
const MARKED = { [NOT_FOUND_PAGE_LOCAL]: true }

/** The route tag the app's route model starts on while rendering `url` with `locals`. */
function routeTagDuring(locals: Record<string, unknown>): string {
    const event = createRequestEvent(new Request(ACCOUNT), { locals })
    const route = provideRequestEvent(event, () =>
        matchRoute({ table, url: currentUrl() })
    )
    return route._tag
}

/** Server markup for `view`, rendered inside a request for `url` with `locals`. */
function renderDuring({
    url,
    locals,
    view,
}: {
    readonly url: string
    readonly locals: Record<string, unknown>
    readonly view: () => JSX.Element
}): string {
    const event = createRequestEvent(new Request(url), { locals })
    return provideRequestEvent(event, () => renderToString(view))
}

/** A table with one client section, so its pages carry client-nav data. */
const page = () => Promise.resolve({ default: () => null })
const app = { client: 'app' } as const
const sectionTable = {
    Home: { path: '/', render: 'ssr', page },
    Admin: { path: '/admin', render: 'ssr', navigation: app, page },
    Board: { path: '/board', render: 'ssr', navigation: app, page },
    NotFound: { path: null, render: 'ssr', page },
} as const satisfies RouteTable

const demoMutations = createMutationRegistry({
    id: 'demo',
    mutations: {
        save: {
            run: async (_input: { readonly name: string }) => ({
                _tag: 'Ok' as const,
                value: null,
            }),
            invalidates: [],
        },
    },
})

describe('currentUrl: a guard-answered NotFound page', () => {
    it('resolves the NotFound route for a matched path when locals carry the NotFound marker, and the matched route without it', () => {
        const marked = { [NOT_FOUND_PAGE_LOCAL]: true }
        expect(routeTagDuring(marked)).toBe('NotFound')
        expect(routeTagDuring({})).toBe('Account')
    })

    it('DocumentShell writes data-ui-not-found on html for a marked request, and none without the marker', () => {
        const shell = () => DocumentShell({ lang: 'en', children: 'Hello' })
        const htmlTag = (locals: Record<string, unknown>) =>
            /<html\b[^>]*>/.exec(
                renderDuring({ url: ACCOUNT, locals, view: shell })
            )?.[0] ?? ''
        expect(htmlTag(MARKED)).toContain('data-ui-not-found')
        expect(htmlTag({})).not.toContain('data-ui-not-found')
    })

    it('PageNavigation emits no client-navigation data for a marked request to a client-section path, and does without the marker', () => {
        const head = (locals: Record<string, unknown>) =>
            renderDuring({
                url: 'https://example.com/admin',
                locals,
                view: () => PageNavigation({ routes: sectionTable }),
            })
        expect(head({})).toContain(CLIENT_NAV_DATA_TYPE)
        expect(head(MARKED)).not.toContain(CLIENT_NAV_DATA_TYPE)
    })

    it("a kit Form's _return on a marked request is the path the visitor asked for", async () => {
        const event = createRequestEvent(new Request(ACCOUNT), {
            locals: MARKED,
        })
        // The form's flash is an async memo, so it needs the streaming render.
        const html = await provideRequestEvent(event, () =>
            renderToStream(() =>
                Form({
                    mutation: demoMutations.save,
                    status: formIdle,
                    onSubmit: () => {},
                    children: 'Save',
                })
            )
        )
        expect(html).toMatch(/name="_return"[^>]*value="\/account\?tab=x"/)
        expect(html).not.toContain('value="/%"')
    })
})
