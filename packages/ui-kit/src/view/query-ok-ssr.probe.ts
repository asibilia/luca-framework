import { isServer, renderToStream } from '@solidjs/web'
/**
 * `<Query ok>` on the SERVER build of Solid (`bun <this file>`);
 * `query-ok-ssr.test.ts` asserts on the JSON it prints. Streams a
 * page whose `<Loading>` holds kit's `renderOkBranch` over an async result,
 * and records when `ok` runs and whether its field reads throw Solid's
 * not-ready error (each throw is a caught exception plus a re-run: the
 * CPU the final review measured on `/`).
 */
import { createComponent, createMemo, Loading } from 'solid-js'

import { renderOkBranch } from './query-ok.ts'

import type { Result } from '../logic/result.ts'

interface Plan {
    readonly id: string
    readonly name: string
    readonly slots: readonly { readonly id: string; readonly item: string }[]
}

let resolved = false
const okRuns: boolean[] = []
const reads: string[] = []

function App() {
    const data = createMemo(
        async (): Promise<Result<Plan, { readonly _tag: 'Down' }>> => {
            await new Promise((done) => setTimeout(done, 10))
            resolved = true
            return {
                _tag: 'Ok',
                value: {
                    id: 'p',
                    name: 'Main',
                    slots: [{ id: 'head', item: 'Helm' }],
                },
            }
        }
    )
    return createComponent(Loading, {
        fallback: 'loading',
        get children() {
            return renderOkBranch(
                data,
                (plan) => {
                    okRuns.push(resolved)
                    return createMemo(() => {
                        try {
                            const text = `${plan.name}:${plan.slots.map((s) => s.item).join(',')}`
                            reads.push(text)
                            return text
                        } catch (error) {
                            reads.push(
                                `throw:${(error as Error).constructor.name}`
                            )
                            throw error
                        }
                    }) as never
                },
                { isPending: () => false }
            )
        },
    })
}

const chunks: string[] = []
await new Promise<void>((done) => {
    renderToStream(() => createComponent(App, {})).pipe({
        write: (chunk: string) => void chunks.push(chunk),
        end: () => done(),
    } as never)
})

console.log(
    JSON.stringify({
        build: isServer ? 'server' : 'client',
        okRuns,
        reads,
        html: chunks.join('').includes('Main:Helm'),
    })
)
