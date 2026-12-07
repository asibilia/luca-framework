import type { KitCommand } from './kit-commands.ts'
import type { Listens } from './listen.ts'
import type { Tagged } from './result.ts'
import type { Subscription } from './subscriptions.ts'

import type { CommandHandlers, InitResult, TraceEntry } from '../view/model.ts'

/**
 * Sends to another page model from a page model's `onTrace` (the planner
 * records into the trace model). Creates the other model if no island has
 * asked for it yet.
 */
export interface PageModelPeers {
    readonly send: <M>(def: PageModelTarget<M>, msg: M) => void
}

/** Any page model that takes `M` Messages (what `PageModelPeers.send` accepts). */
export interface PageModelTarget<M> {
    readonly _tag: 'PageModelDef'
    readonly spec: {
        readonly name: string
        readonly update: (model: never, msg: M) => unknown
    }
}

/** App Command handlers; optional when every Command is a kit Command. */
type PageCommandsOption<Cmd extends Tagged, Msg> = [
    Exclude<Cmd, KitCommand>,
] extends [never]
    ? { readonly commands?: CommandHandlers<Cmd, Msg> }
    : { readonly commands: CommandHandlers<Cmd, Msg> }

/** What `definePageModel` takes: `createModel`'s options plus a `name`. */
export type PageModelSpec<Model, Msg, Cmd extends Tagged> = {
    /**
     * Unique on the page (`"planner"`, `"route"`): names the model's detached
     * root (`pm-<name>`), so its owner ids never mix with an island's.
     */
    readonly name: string
    /**
     * Survive client navigation within the page's section (`navigation: {
     * client: "<section>" }` routes, see `packages/ui-kit/docs/ui-kit-page-transitions.md`; a page
     * of another section is a full load and starts over): the instance, its state, timers and
     * subscriptions carry over to the next page instead of being disposed.
     * The next page's islands hydrate against `init` (what its server HTML
     * was rendered from) and then show the carried-over state: one
     * fine-grained update after the pass. Use it for drafts and UI state
     * that should outlive a page (the planner's unsaved edits); leave it off
     * for anything tied to one page's URL (the route model). Full page loads
     * start from `init` as always.
     */
    readonly persist?: boolean
    /**
     * Initial model, `[model, commands]`, or a thunk returning either. Runs
     * once per page on the server (SSR, prerender) and once in the browser:
     * it must give both the same model (read only the URL, constants, or
     * the page's `url`; never time, randomness or storage). Init Commands run
     * in the browser after every island on the page has hydrated.
     */
    readonly init:
        | InitResult<Model, Cmd>
        | ((page: PageInfo) => InitResult<Model, Cmd>)
    readonly update: (
        model: Model,
        msg: Msg
    ) => Model | readonly [Model, readonly Cmd[]]
    readonly listens?: Listens<Msg> | readonly Listens<Msg>[]
    readonly urlChanged?: (url: string) => Msg
    readonly subscriptions?: (model: Model) => readonly Subscription<Msg>[]
    /** Every Message + its Commands, with the page's other models to send to. */
    readonly onTrace?: (
        entry: TraceEntry<Msg, Cmd>,
        peers: PageModelPeers
    ) => void
} & PageCommandsOption<Cmd, Msg>

/**
 * A page model's definition: plain data, made once at module level and
 * looked up by islands (`usePageModel(def)`). Carries no state; the state
 * lives in the page's `<AppScope>` (one instance per SSR request, one per
 * browser page).
 */
export interface PageModelDef<Model, Msg, Cmd extends Tagged = never> {
    readonly _tag: 'PageModelDef'
    readonly spec: PageModelSpec<Model, Msg, Cmd>
}

/**
 * Declares a page model: a Foldkit model (`init` / `update` / Commands /
 * `listens` / `subscriptions`) that several islands on one page share.
 *
 * Each page gets one instance, created on first use outside every island
 * root (Solid signals work across roots), so every island that calls
 * `usePageModel(def)` gets the same fine-grained `state()` and `send`. On
 * the server the same model renders the static HTML from its init state;
 * the browser creates it from the same init, so hydration matches.
 *
 * Island-local state stays `createModel` inside the island.
 *
 * @example
 * ```ts
 * // planner.page-model.ts
 * export const plannerPage = definePageModel({
 *   name: "planner",
 *   init: initialPlanModel,
 *   update: updatePlan,
 *   commands: createPlanCommands(),
 *   listens: plannerListens,
 *   onTrace: (entry, peers) => peers.send(tracePage, recordedOf(entry)),
 * });
 *
 * // planner-island.tsx and trace-island.tsx
 * const [plan, send] = usePageModel(plannerPage);
 * ```
 */
export function definePageModel<Model, Msg, Cmd extends Tagged = never>(
    spec: PageModelSpec<Model, Msg, Cmd>
): PageModelDef<Model, Msg, Cmd> {
    return { _tag: 'PageModelDef', spec }
}

/** What a page model's `init` is given: the page's URL (path and query). */
export interface PageInfo {
    readonly url: string
}
