/**
 * Command-runner probe on the browser build of Solid
 * (`bun --conditions=browser <this file>`); `command-runner.test.ts`
 * asserts on the JSON it prints.
 *
 * The model's own writes must commit while a Command's async work is in
 * flight (round 2 A1: running the work inside a Solid `action` held them,
 * so "Saving..." never showed and Solid warned SILENT_HOLD):
 * 1. `SaveRequested` writes `Saving` and starts a call that has not resolved;
 * 2. after `flush()`, the store already reads `Saving`;
 * 3. an unrelated `Edited` sent during the call commits at once;
 * 4. the call resolves -> `SaveSucceeded` -> `Saved`.
 */
import { createRoot, flush } from 'solid-js'

import { createModel } from './model.ts'

import { createMutationRegistry } from '../logic/mutation-def.ts'
import { ok, type Result } from '../logic/result.ts'

type Model = {
    readonly save: 'Idle' | 'Saving' | 'Saved'
    readonly note: string
}
type Msg =
    | { readonly _tag: 'SaveRequested' }
    | { readonly _tag: 'Edited'; readonly note: string }
    | { readonly _tag: 'SaveSucceeded' }
type Cmd = { readonly _tag: 'Persist' }

let resolveCall: (value: Result<string, never>) => void = () => {}
const mutations = createMutationRegistry({
    id: 'probe',
    mutations: {
        persist: {
            run: (_input: void) =>
                new Promise<Result<string, never>>(
                    (resolve) => (resolveCall = resolve)
                ),
            invalidates: [],
        },
    },
})
const warnings: string[] = []
const originalWarn = console.warn
console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(' '))
}

const seen: Record<string, string> = {}
let dispose = () => {}
let read: () => Model = () => ({ save: 'Idle', note: '' })
let send: (msg: Msg) => void = () => {}

createRoot((d) => {
    dispose = d
    const [state, sendMsg] = createModel<Model, Msg, Cmd>({
        init: { save: 'Idle', note: '' },
        update: (model, msg) => {
            switch (msg._tag) {
                case 'SaveRequested':
                    return [{ ...model, save: 'Saving' }, [{ _tag: 'Persist' }]]
                case 'Edited':
                    return [{ ...model, note: msg.note }, []]
                case 'SaveSucceeded':
                    return [{ ...model, save: 'Saved' }, []]
            }
        },
        commands: {
            Persist: (_cmd, ctx) => {
                ctx.mutate({
                    mutation: mutations.persist,
                    input: undefined,
                    toMessage: () => ({
                        _tag: 'SaveSucceeded',
                    }),
                })
            },
        },
    })
    read = state
    send = sendMsg
})

send({ _tag: 'SaveRequested' })
flush()
seen.busyWhileInFlight = read().save

send({ _tag: 'Edited', note: 'typed during the call' })
flush()
seen.unrelatedWhileInFlight = read().note
seen.stillBusy = read().save

resolveCall(ok('ok'))
await Promise.resolve()
await Promise.resolve()
flush()
seen.afterResolve = read().save

dispose()

// Init Commands (Elm `init` -> [model, commands]): the model starts with the
// plain init value; the Command runs once after the owner settles, and its
// Message lands afterwards.
type InitMsg = { readonly _tag: 'Started'; readonly by: string }
let readInit: () => { readonly status: string } = () => ({ status: '?' })
let initRuns = 0
let disposeInit = () => {}
createRoot((d) => {
    disposeInit = d
    const [state] = createModel<
        { readonly status: string },
        InitMsg,
        { readonly _tag: 'Start' }
    >({
        init: () => [{ status: 'Initial' }, [{ _tag: 'Start' }]],
        update: (_model, msg) => [{ status: `Started by ${msg.by}` }, []],
        commands: {
            Start: (_cmd, ctx) => {
                initRuns += 1
                ctx.send({ _tag: 'Started', by: 'init command' })
            },
        },
    })
    readInit = state
    seen.initBeforeSettle = state().status
})
flush()
await Promise.resolve()
flush()
seen.initAfterSettle = readInit().status
seen.initRuns = String(initRuns)
disposeInit()

console.warn = originalWarn
console.log(
    JSON.stringify({
        ...seen,
        holdWarnings: warnings.filter((w) => w.includes('HOLD')).length,
    })
)
