import { attrOf } from './map-dom'

/**
 * Runs a webview page's inline script against a tiny fake DOM, so a test
 * can click an element and see what the page posts to the extension. It
 * runs the script exactly as the page holds it: a script that fails to
 * load throws here, the same way it would in the webview.
 *
 * The fake DOM has no elements: `querySelector` finds nothing, so only
 * the click handlers matter. A clicked element matches `closest(selector)`
 * only on itself, for `[name]` and `[name="value"]` selectors.
 *
 * @example
 * const page = runPageScript({ html })
 * page.click({ attrs: 'data-id="next_stop"' })
 * page.posted // [{ type: 'button', id: 'next_stop' }]
 */

type FakeElement = {
    getAttribute: (name: string) => string | null
    closest: (selector: string) => FakeElement | null
}

const fakes = new WeakSet<object>()

/** `target instanceof Element` in the page is true only for fakes. */
const FAKE_ELEMENT = {
    [Symbol.hasInstance]: (value: unknown) =>
        typeof value === 'object' && value !== null && fakes.has(value),
}

const fakeElement = ({ attrs }: { attrs: string }): FakeElement => {
    const getAttribute = (name: string) => attrOf({ attrs, name })
    const made: FakeElement = {
        getAttribute,
        closest: (selector) => {
            const match = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(selector)
            if (match === null) return null
            const value = getAttribute(match[1] ?? '')
            if (value === null) return null
            return match[2] === undefined || match[2] === value ? made : null
        },
    }
    fakes.add(made)
    return made
}

const scriptOf = ({ html }: { html: string }): string => {
    const match = /<script nonce="[^"]*">([\s\S]*?)<\/script>/.exec(html)
    if (match === null) throw new Error('The page has no inline script.')
    return match[1] ?? ''
}

export const runPageScript = ({ html }: { html: string }) => {
    const posted: unknown[] = []
    const clicks: ((event: { target: unknown }) => void)[] = []
    const vscode = {
        postMessage: (message: unknown) => posted.push(message),
        getState: () => null,
        setState: () => undefined,
    }
    const document = {
        addEventListener: (
            type: string,
            listener: (event: { target: unknown }) => void
        ) => {
            if (type === 'click') clicks.push(listener)
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        documentElement: { style: { setProperty: () => undefined } },
    }
    const window = { addEventListener: () => undefined, scrollTo: () => {} }
    const run = new Function(
        'acquireVsCodeApi',
        'document',
        'window',
        'requestAnimationFrame',
        'Element',
        'ResizeObserver',
        scriptOf({ html })
    )
    run(
        () => vscode,
        document,
        window,
        () => 0,
        FAKE_ELEMENT,
        undefined
    )
    return {
        posted,
        /** Clicks an element with these attributes (`name="value"` pairs). */
        click: ({ attrs }: { attrs: string }) => {
            const target = fakeElement({ attrs })
            for (const listener of clicks) listener({ target })
        },
    }
}
