import { expect } from 'bun:test'

import type { Tagged } from '../logic/result.ts'

export interface Story<Model, Msg, Cmd> {
    send(msg: Msg): Story<Model, Msg, Cmd>
    expectModel(check: (model: Model) => void): Story<Model, Msg, Cmd>
    expectCommands(expected: readonly Cmd[]): Story<Model, Msg, Cmd>
    model(): Model
    lastCommands(): readonly Cmd[]
    allCommands(): readonly Cmd[]
}

type UpdateWithCommands<Model, Msg, Cmd> = (
    model: Model,
    msg: Msg
) => readonly [Model, readonly Cmd[]]

type UpdatePlain<Model, Msg> = (model: Model, msg: Msg) => Model

function isCommandTuple<Model, Cmd>(
    result: unknown
): result is readonly [Model, readonly Cmd[]] {
    return (
        Array.isArray(result) && result.length === 2 && Array.isArray(result[1])
    )
}

/**
 * Foldkit-style 0ms test runner for pure `update` state machines.
 * Zero DOM, zero JSX, zero timers.
 */
export function story<Model, Msg, Cmd extends Tagged>(
    update: UpdateWithCommands<Model, Msg, Cmd>,
    init: Model
): Story<Model, Msg, Cmd>
export function story<Model, Msg>(
    update: UpdatePlain<Model, Msg>,
    init: Model
): Story<Model, Msg, never>
export function story<Model, Msg, Cmd extends Tagged = never>(
    update: UpdateWithCommands<Model, Msg, Cmd> | UpdatePlain<Model, Msg>,
    init: Model
): Story<Model, Msg, Cmd> {
    let current: Model = init
    let last: readonly Cmd[] = []
    const all: Cmd[] = []

    const api: Story<Model, Msg, Cmd> = {
        send(msg) {
            const out = update(current, msg)
            if (isCommandTuple<Model, Cmd>(out)) {
                current = out[0]
                last = out[1]
                all.push(...out[1])
            } else {
                current = out as Model
                last = []
            }
            return api
        },
        expectModel(check) {
            check(current)
            return api
        },
        expectCommands(expected) {
            expect(last).toEqual(expected)
            return api
        },
        model() {
            return current
        },
        lastCommands() {
            return last
        },
        allCommands() {
            return all
        },
    }

    return api
}

export * from './fake-bindings.ts'
export * from './fake-mailer.ts'
export * from './fake-room.ts'
export {
    renderHtml,
    renderHtmlAsync,
    type RenderedHtml,
    type ViewComponent,
} from './render-html.ts'
export type { HtmlElement, HtmlNode, HtmlText } from './html-tree.ts'
export { runViewProbe } from './run-view-probe.ts'
