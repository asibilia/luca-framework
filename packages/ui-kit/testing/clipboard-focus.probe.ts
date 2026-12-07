/**
 * Clipboard and focus Command probe on the browser build of Solid
 * (`bun --conditions=browser <this file>`); `command-runner.test.ts` asserts
 * on the JSON it prints. The browser is a small fake: a clipboard, and a
 * document that finds elements by `data-focus-id`.
 */
import { focus, writeClipboard } from '../src/logic/index.ts'
import { createCommandRunner } from '../src/view/command-runner.ts'

type Seen = { readonly _tag: 'Clip'; readonly result: unknown }
const sent: Seen[] = []
const focused: string[] = []
const warnings: string[] = []

const g = globalThis as Record<string, unknown>
g.window = globalThis
let clipboardMode: 'accept' | 'refuse' = 'accept'
const written: string[] = []
Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
        clipboard: {
            writeText: (text: string) =>
                clipboardMode === 'refuse'
                    ? Promise.reject(new Error('NotAllowedError'))
                    : (written.push(text), Promise.resolve()),
        },
    },
})
const parts = new Set(['name-field', 'title'])
const find = (selector: string) => {
    const match = /^\[data-focus-id=["']?([^"'\]]+)["']?\]$/.exec(selector)
    const id = match?.[1]
    return id !== undefined && parts.has(id)
        ? { focus: () => focused.push(id) }
        : null
}
g.document = {
    querySelector: find,
    querySelectorAll: (selector: string) => {
        const found = find(selector)
        return found ? [found] : []
    },
}
console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(' '))
}

const runner = createCommandRunner<Seen, never>(
    {} as never,
    (msg) => sent.push(msg),
    null
)
const run = (cmd: unknown) => runner.run([cmd as never])
const settle = async () => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve()
}

run(
    writeClipboard({
        text: 'hello',
        toMessage: (result: unknown) => ({ _tag: 'Clip', result }),
    })
)
await settle()
clipboardMode = 'refuse'
run(
    writeClipboard({
        text: 'nope',
        toMessage: (result: unknown) => ({ _tag: 'Clip', result }),
    })
)
await settle()

run(focus({ id: 'name-field' }))
run(focus({ id: 'missing-part' }))
// The update that asks for focus also reveals the part: Solid commits the
// write on a microtask queued before the Command runs.
queueMicrotask(() => parts.add('late-field'))
run(focus({ id: 'late-field' }))
await settle()

console.log(
    JSON.stringify({
        written,
        clips: sent.map((m) => m.result),
        focused,
        warnings,
    })
)
