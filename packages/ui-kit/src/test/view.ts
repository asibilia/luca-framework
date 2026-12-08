/**
 * `@alecsibilia/ui-kit/test/view`: `renderView`, which mounts a view with
 * Solid's browser build inside a view probe (`<name>.view.probe.tsx`, run
 * by `runViewProbe` with `test/dom-preload`) and drives it like a user.
 */
import * as web from '@solidjs/web'
import { flush } from 'solid-js'

import type { ViewComponent } from './render-html.ts'
import { getByRoleIn } from './role-query.ts'

/** What `renderView` returns: queries, user actions, and the Messages sent. */
export interface RenderedView<Msg> {
    /**
     * The one element with this role and accessible name.
     *
     * @throws when none matches or more than one does, naming the role and name
     */
    getByRole(role: string, name: string): Element
    /** Clicks the element with this role and name. */
    click(role: string, name: string): void
    /** Types `text` into the field with this role and name (replacing its value). */
    type(role: string, name: string, text: string): void
    /**
     * Chooses `option` (its value or its label) in the select with this role
     * and name, or the radio with that label inside a radio group.
     */
    choose(role: string, name: string, option: string): void
    /** The Messages the view sent, in order. */
    readonly sent: readonly Msg[]
    /** Unmounts the view and removes its container. */
    unmount(): void
}

const childrenOf = (el: Element) => Array.from(el.children)

/** Dispatches a bubbling event (`Event` is happy-dom's under the preload). */
function fire(el: Element, type: string) {
    el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }))
}

/** Clicks like a user: `click()` on an HTML element, else a click event. */
function clickOn(el: Element) {
    if (el instanceof HTMLElement) el.click()
    else fire(el, 'click')
}

function setValue(el: Element, value: string) {
    if (
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement
    ) {
        el.value = value
        return
    }
    throw new Error(`<${el.tagName.toLowerCase()}> has no value to set`)
}

function optionValue(select: HTMLSelectElement, option: string): string {
    const found = Array.from(select.options).find(
        (o) => o.value === option || o.text.trim() === option
    )
    if (found === undefined) {
        throw new Error(`no option "${option}" to choose`)
    }
    return found.value
}

/**
 * Mounts a view with its state and a recording `send`, under Solid's
 * browser build and the happy-dom document `test/dom-preload` installs.
 * Find elements only by role and accessible name; `click`, `type` and
 * `choose` act like a user, and `sent` lists the Messages sent, in order.
 * The state is fixed: check what the view sends, and test what `update`
 * does with it in the model's `story()` test.
 *
 * @example
 * const view = renderView({ view: NotesPanel, state: initialNotesModel })
 * view.click('button', 'Add one')
 * console.log(JSON.stringify({ sent: view.sent }))
 */
export function renderView<State, Msg>({
    view,
    state,
}: {
    view: ViewComponent<State, Msg>
    state: State
}): RenderedView<Msg> {
    const sent: Msg[] = []
    const container = document.createElement('div')
    document.body.append(container)
    const dispose = web.render(
        () => view({ state, send: (msg) => void sent.push(msg) }),
        container
    )
    flush()
    const getByRole = (role: string, name: string) =>
        getByRoleIn({ root: container, children: childrenOf, role, name })
    return {
        getByRole,
        click(role, name) {
            clickOn(getByRole(role, name))
            flush()
        },
        type(role, name, text) {
            const el = getByRole(role, name)
            setValue(el, text)
            fire(el, 'input')
            fire(el, 'change')
            flush()
        },
        choose(role, name, option) {
            const el = getByRole(role, name)
            if (el instanceof HTMLSelectElement) {
                el.value = optionValue(el, option)
                fire(el, 'input')
                fire(el, 'change')
            } else {
                clickOn(
                    getByRoleIn({
                        root: el,
                        children: childrenOf,
                        role: 'radio',
                        name: option,
                    })
                )
            }
            flush()
        },
        sent,
        unmount() {
            dispose()
            container.remove()
        },
    }
}
