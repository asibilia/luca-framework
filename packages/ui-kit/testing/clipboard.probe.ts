/**
 * Clipboard Command probe on the browser build of Solid
 * (`bun --conditions=browser <this file>`); `command-runner-clipboard.test.ts`
 * asserts on the JSON it prints. The browser's clipboard is a small fake
 * that accepts, then refuses. The `focus` Command has a real-DOM view probe,
 * `view-probe/focus.view.probe.tsx`.
 */
import { writeClipboard } from '../src/logic/index.ts'
import { createCommandRunner } from '../src/view/command-runner.ts'

type Seen = { readonly _tag: 'Clip'; readonly result: unknown }
const sent: Seen[] = []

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

console.log(JSON.stringify({ written, clips: sent.map((m) => m.result) }))
