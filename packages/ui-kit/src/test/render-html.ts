import { createRequestEvent, renderToString, type JSX } from '@solidjs/web'
import { provideRequestEvent } from '@solidjs/web/storage'

import { parseHtml, type HtmlElement } from './html-tree.ts'
import { getByRoleIn } from './role-query.ts'

/** A view as the kit's view layer writes it: state in, Messages out. */
export type ViewComponent<State, Msg> = (props: {
    readonly state: State
    readonly send: (msg: Msg) => void
}) => JSX.Element

/** What `renderHtml` returns: the markup, and role-and-name queries over it. */
export interface RenderedHtml {
    /** The markup the server would send for the view. */
    readonly html: string
    /**
     * The one element with this role and accessible name.
     *
     * @throws when none matches or more than one does, naming the role and name
     */
    getByRole(role: string, name: string): HtmlElement
}

/**
 * Renders a view the way the server does (Solid's server build, under plain
 * `bun test` with the kit's `test/solid-preload`), and returns its `html`
 * with role-and-name queries: the "what the server would send" check.
 * Nothing here can be clicked; drive a view with `renderView` in a view
 * probe for that. With `request`, the view renders inside a request event
 * for it (`getRequestEvent()` sees it: `DocumentShell` reads its
 * `ui_theme` cookie).
 *
 * @example
 * const page = renderHtml({ view: NotesPanel, state: initialNotesModel })
 * expect(page.html).toContain('Notes: 0')
 * page.getByRole('button', 'Add one')
 */
export function renderHtml<State, Msg>({
    view,
    state,
    send = () => {},
    request,
}: {
    view: ViewComponent<State, Msg>
    state: State
    send?: (msg: Msg) => void
    request?: Request
}): RenderedHtml {
    const render = () => renderToString(() => view({ state, send }))
    const html = request
        ? provideRequestEvent(
              createRequestEvent(request, { locals: {} }),
              render
          )
        : render()
    const root = parseHtml(html)
    return {
        html,
        getByRole: (role, name) =>
            getByRoleIn({ root, children: (el) => el.children, role, name }),
    }
}
