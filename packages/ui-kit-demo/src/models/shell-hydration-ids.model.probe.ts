import {
    every,
    listen,
    navigate,
    readStorage,
    refetch,
    routePathsOf,
} from '@alecsibilia/ui-kit/logic'
// Kit internal path: the `view` entry loads JSX, which this plain `bun`
// run can't compile.
import { createModel } from '@alecsibilia/ui-kit/test/probe'
import { isServer } from '@solidjs/web'
/**
 * Hydration-id parity probe for `createModel` with init Commands (round 3
 * found a server/client mismatch there). Run it twice: `bun <this file>`
 * (server build of Solid) and `bun --conditions=browser <this file>`
 * (client build); `shell-hydration-ids.model.test.ts` beside it compares them.
 *
 * Each scenario creates a model under an id-bearing root (inside
 * `<AppScope>`'s context, as in the app), then records the id of the next
 * sibling owner: the DOM rendered after a model must get the same
 * hydration key on both sides. `gatedInit` reproduces the bug class (init
 * work scheduled only in the browser) so the test proves it detects drift.
 */
import { createMemo, createRoot, getOwner, onSettled } from 'solid-js'

import { initArchitecture, updateArchitecture } from './architecture.model.ts'
import { initRoute, updateRoute, urlChanged } from './shell.model.ts'

import { routeCommands } from '../commands/shell.commands.ts'
import { routeAuth, routes } from '../routes.ts'

type Msg =
    | { readonly _tag: 'Tick' }
    | {
          readonly _tag: 'Read'
          readonly values: Readonly<Record<string, string>>
      }
type Model = { readonly n: number }
const update = (m: Model): readonly [Model, readonly never[]] => [m, []]

function nextSiblingId(setup: () => void): string | undefined {
    let id: string | undefined
    createRoot(
        (dispose) => {
            setup()
            createMemo(() => {
                id = getOwner()?.id ?? undefined
                return id
            })()
            dispose()
        },
        { id: 'm' }
    )
    return id
}

const read = (values: Readonly<Record<string, string>>): Msg => ({
    _tag: 'Read',
    values,
})

console.log(
    JSON.stringify({
        build: isServer ? 'server' : 'client',
        plain: nextSiblingId(() => {
            createModel({ init: { n: 0 }, update: (m: Model) => m })
        }),
        initCommands: nextSiblingId(() => {
            createModel<Model, Msg, ReturnType<typeof readStorage<Msg>>>({
                init: [
                    { n: 0 },
                    [readStorage({ keys: ['k'], toMessage: read })],
                ],
                update,
            })
        }),
        initCommandsWithEverything: nextSiblingId(() => {
            createModel<Model, Msg, ReturnType<typeof navigate>>({
                init: () => [
                    { n: 0 },
                    [navigate({ href: '/x', replace: true })],
                ],
                update,
                urlChanged: (): Msg => ({ _tag: 'Tick' }),
                subscriptions: () => [
                    every({
                        ms: 1000,
                        toMessage: (): Msg => ({ _tag: 'Tick' }),
                    }),
                ],
            })
        }),
        // The app's own init-Command models: the shell on a prerendered page
        // (refetches the viewer) and the architecture workbench (reads drafts).
        shellOnPrerenderedPage: nextSiblingId(() => {
            createModel({
                init: () =>
                    initRoute(routePathsOf(routes), routeAuth, '/architecture'),
                update: updateRoute,
                commands: routeCommands,
                urlChanged,
            })
        }),
        architecture: nextSiblingId(() => {
            createModel({
                init: initArchitecture,
                update: updateArchitecture,
                commands: {} as never,
            })
        }),
        listens: nextSiblingId(() => {
            try {
                createModel({
                    init: { n: 0 },
                    update: (m: Model) => m,
                    listens: listen<Msg>('x')({}),
                })
            } catch {
                // No <AppScope> in the probe: createModel({ listens }) throws on both sides alike.
            }
        }),
        gatedInit: nextSiblingId(() => {
            if (!isServer) onSettled(() => {})
            void refetch
        }),
    })
)
