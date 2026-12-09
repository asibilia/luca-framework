import { definePageModel, every } from '@alecsibilia/ui-kit/logic'
// Kit internals: a page model in an explicit scope (no public export), and
// the scope from its own module (the `view` entry loads JSX, which this
// plain `bun` run can't compile).
import { createKitScope } from '@alecsibilia/ui-kit/test/probe'
import { pageModelIn } from '@alecsibilia/ui-kit/test/probe'
import { isServer } from '@solidjs/web'
/**
 * Page models across a client navigation, in Solid's browser build
 * (`bun --conditions=browser`; `shell-navigation.model.test.ts` beside it runs it).
 *
 * A scope lives as long as the document. `scope.nextPage()` (the swap)
 * disposes page models that aren't `persist` (their timers stop) and keeps
 * the persisted ones running. While the next page's islands hydrate, a
 * persisted model reads as its `init` (what the server rendered), then as
 * its live state once the pass ends: one fine-grained update. Persisted
 * models are scoped to their section: `nextPage` into another section
 * disposes them too (the runtime never swaps across sections; a full
 * load resets everything).
 */
import { createRoot, createRenderEffect } from 'solid-js'

type Msg = { readonly _tag: 'Tick' } | { readonly _tag: 'Edited' }
type Model = { readonly ticks: number; readonly edits: number }
const update = (m: Model, msg: Msg): Model =>
    msg._tag === 'Tick'
        ? { ...m, ticks: m.ticks + 1 }
        : { ...m, edits: m.edits + 1 }

const draft = definePageModel<Model, Msg>({
    name: 'draft',
    persist: true,
    init: { ticks: 0, edits: 0 },
    update,
    subscriptions: () => [
        every({ ms: 5, toMessage: () => ({ _tag: 'Tick' }) as const }),
    ],
})
const plain = definePageModel<Model, Msg>({
    name: 'plain',
    init: { ticks: 0, edits: 0 },
    update,
    subscriptions: () => [
        every({ ms: 5, toMessage: () => ({ _tag: 'Tick' }) as const }),
    ],
})

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const out: Record<string, unknown> = { build: isServer ? 'server' : 'client' }

const scope = createKitScope({ section: 'app' })
const [draftState, sendDraft] = pageModelIn({ scope, def: draft })
const [plainState] = pageModelIn({ scope, def: plain })
sendDraft({ _tag: 'Edited' })
scope.page.markHydrated()
await sleep(40)
out.page1 = {
    draftTicks: draftState().ticks > 0,
    plainTicks: plainState().ticks > 0,
    draftEdits: draftState().edits,
}

// The swap: old page gone.
scope.nextPage('app')
const plainAtSwap = plainState().ticks
await sleep(40)
out.afterSwap = {
    plainStopped: plainState().ticks === plainAtSwap,
    draftRunning: draftState().ticks > 0,
    plainForgotten: !scope.pageModels.has(plain),
    draftKept: scope.pageModels.has(draft),
}

// The next page's pass: its islands ask for both models.
const seen: number[] = []
const [masked, sendMasked] = pageModelIn({ scope, def: draft })
const [freshPlain] = pageModelIn({ scope, def: plain })
createRoot(() => {
    createRenderEffect(
        () => masked().edits,
        (edits) => {
            seen.push(edits)
        }
    )
})
out.duringPass = {
    maskedIsInit: masked().edits === 0 && masked().ticks === 0,
    liveUntouched: draftState().edits === 1,
    sameSend: sendMasked === sendDraft,
    freshPlain: freshPlain().ticks === 0 && freshPlain !== plainState,
}
scope.page.markHydrated()
await sleep(0)
await sleep(0)
out.afterPass = { maskedIsLive: masked().edits === 1, renders: seen }

// Into another section: the persisted model goes too (its subscription stops).
scope.nextPage('account')
const draftAtCross = draftState().ticks
await sleep(40)
out.acrossSections = {
    section: scope.section,
    draftStopped: draftState().ticks === draftAtCross,
    draftForgotten: !scope.pageModels.has(draft),
}
console.log(JSON.stringify(out))
process.exit(0)
