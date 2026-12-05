/** @jsxImportSource @solidjs/web */

import { getRequestEvent, HydrationScript, isServer } from '@solidjs/web'
import {
    createComponent,
    createSignal,
    flush,
    Hydration,
    isHydratable,
    onSettled,
    Show,
    type Component,
    type Element as SolidElement,
} from 'solid-js'

import { useKitScope, useSite } from './app-scope.ts'
import { IslandBody, lazyIsland } from './island-root.ts'

import {
    ISLAND_CLASS,
    type IslandDef,
    type IslandModule,
    type Json,
    type LazyIslandWake,
} from '../logic/island-def.ts'
import {
    onWake,
    recordInteractions,
    replayInto,
} from '../runtime/island-wake.ts'

export type { Json } from '../logic/island-def.ts'

/** When a nested client-only island (`<Island load>` inside a hydrated island) renders. */
export type IslandWake = 'visible' | 'interaction' | 'idle' | 'load'

/** Props the nested island component receives: its JSON props plus `send` to the host. */
export type IslandComponentProps<P, Msg> = P & {
    /** Sends a JSON Message to the host island's model (a no-op without a host `send`). */
    readonly send: (msg: Msg) => void
}

/**
 * A client-only widget inside a hydrated island (the host island's model
 * gets its Messages through `send`). Rendered fresh on the client when its
 * wake trigger fires, over the server's `fallback`; never hydrated.
 */
export interface NestedIslandProps<P extends object, Msg = never> {
    readonly wake: IslandWake
    readonly load: () => Promise<{
        readonly default: Component<IslandComponentProps<P, Msg>>
    }>
    /** JSON-only props (reactive: the island sees new values in place). No functions. */
    readonly props: Json<P>
    /**
     * The host model's `send`. The island talks back only with Messages: the
     * kit gives the island component a `send` that forwards to this one.
     */
    readonly send?: (msg: Msg) => void
    readonly fallback: SolidElement
}

/**
 * A page-level island: an entry of the app's island table
 * (`defineIslands`), rendered in a page's static HTML.
 * - `wake: "load"` entries: no `fallback` (the server renders the island
 *   itself, and the browser hydrates it at load).
 * - lazy entries: a required `fallback` (real, semantic server HTML the
 *   island replaces when it wakes).
 */
export type PageIslandProps<P, W> = {
    readonly of: IslandDef<P, W & ('load' | LazyIslandWake)>
    /** JSON-only props, serialized into the root element (`data-kit-props`). */
    readonly props: Json<P>
    /**
     * Keep this island alive across client navigation within its section
     * (`navigation: { client: "<section>" }` routes): when the next page renders the same island with the
     * same props, the live element (DOM, root, model, sockets) moves into
     * the next page instead of the new server HTML being hydrated. Astro's
     * `transition:persist`, keyed by island name + props. No effect on full
     * page loads.
     */
    readonly persist?: boolean
} & ([W] extends ['load']
    ? { readonly fallback?: never }
    : { readonly fallback: SolidElement })

/** Back-compat name for the nested island's props. */
export type IslandProps<P extends object, Msg = never> = NestedIslandProps<
    P,
    Msg
>

/**
 * Nested client-only island (inside a hydrated island).
 *
 * - On SSR and initial hydration: renders semantic HTML `fallback` with
 *   `data-island-state="fallback"` (zero island JS loaded).
 * - On the client, after hydration settles (`onSettled`): attaches the chosen
 *   wake trigger (`visible` | `interaction` | `idle` | `load`), dynamically
 *   imports the lazy chunk via `load()`, and swaps in the interactive client
 *   component with `data-island-state="active"`.
 * - Talking back: an island never takes function props. Its props are JSON;
 *   the host passes its model's `send`, and the island component receives
 *   a `send` prop that forwards JSON Messages to it (typed by the host's
 *   Message union). Like an Astro island with a typed event channel.
 * - The interaction that wakes it is not lost: the last click or focus on an
 *   interactive fallback element before the island mounts is replayed on the
 *   island element with the same tag and label (see `replayInto`). A
 *   fallback that wants its first click to act renders the same controls
 *   (same labels) as the island.
 * - If the chunk fails to load (offline, a deploy replaced the chunk), the
 *   error is logged, the semantic fallback stays, and the host gets
 *   `data-island-state="failed"`.
 */
function NestedIsland<P extends object, Msg = never>(
    props: NestedIslandProps<P, Msg>
): SolidElement {
    if (isServer && !isHydratable()) {
        throw new Error(
            '<Island load> is a client-only widget inside a hydrated island. On a static page, add the island to the island table (defineIslands) and render <Island of={islands.name}>.'
        )
    }
    const [loaded, setLoaded] = createSignal<Component<
        IslandComponentProps<P, Msg>
    > | null>(null)
    const sendToHost = (msg: Msg): void => {
        props.send?.(msg)
    }
    const [failed, setFailed] = createSignal(false)
    let hostEl: HTMLDivElement | undefined

    onSettled(() => {
        const el = hostEl
        if (!el || typeof window === 'undefined') return
        let disposed = false
        const recorder = recordInteractions(el)
        const cancelWake = onWake(el, props.wake, () => {
            props.load().then(
                (mod) => {
                    if (disposed) return
                    recorder.stop()
                    setLoaded(() => mod.default)
                    flush()
                    replayInto(el, recorder.last())
                },
                (error: unknown) => {
                    console.error(
                        '[Island] Failed to load the island chunk; keeping its fallback:',
                        error
                    )
                    recorder.stop()
                    if (!disposed) setFailed(true)
                }
            )
        })
        return () => {
            disposed = true
            recorder.stop()
            cancelWake()
        }
    })

    return (
        <div
            data-island=""
            data-island-wake={props.wake}
            data-island-state={
                loaded() ? 'active' : failed() ? 'failed' : 'fallback'
            }
            ref={(el) => {
                hostEl = el
            }}
        >
            <Show when={loaded()} keyed fallback={props.fallback}>
                {(Comp) => <Comp {...(props.props as P)} send={sendToHost} />}
            </Show>
        </div>
    )
}

/** Plain JSON copy (what the browser will parse back from `data-kit-props`). */
function jsonCopy(value: unknown): {
    readonly text: string
    readonly value: unknown
} {
    const text = JSON.stringify(value ?? {})
    return { text, value: JSON.parse(text) as unknown }
}

function PageIsland<P, W>(props: PageIslandProps<P, W>): SolidElement {
    if (!isServer || isHydratable()) {
        throw new Error(
            `<Island of={islands.${props.of.name}}> belongs in a page's static HTML, not inside another island. Inside an island, use a component, or <Island load> for a client-only widget.`
        )
    }
    const scope = useKitScope()
    if (!scope) throw new Error('<Island of> needs <AppScope> (the page root).')
    const site = useSite()
    const def = props.of
    const json = jsonCopy(props.props)
    const persistKey =
        props.persist === true ? `${def.name}:${json.text}` : undefined
    if (def.wake !== 'load') {
        // Client-only: the fallback is the server HTML; the client entry
        // renders the island over it when `wake` fires.
        return (
            <div
                data-kit-island={def.name}
                data-kit-wake={def.wake}
                data-kit-props={json.text}
                data-island-state="fallback"
                data-kit-persist={persistKey}
            >
                {props.fallback}
            </div>
        )
    }
    const id = `i${scope.islands.count++}_`
    return (
        <div
            class={ISLAND_CLASS}
            data-kit-island={def.name}
            data-kit-island-id={id}
            data-kit-props={json.text}
            data-kit-persist={persistKey}
        >
            <Hydration id={id}>
                {createComponent(IslandBody, {
                    scope,
                    site,
                    component: lazyIsland(
                        def.load as () => Promise<IslandModule<unknown>>
                    ),
                    props: json.value,
                })}
            </Hydration>
        </div>
    )
}

/**
 * An island: the only part of a page that ships JS.
 *
 * **Page level** (`of`): an entry of the app's island table, in a page's
 * static HTML (everything under `<AppScope>` is static server HTML).
 * - `wake: "load"` entries hydrate at page load, all in one pass. The
 *   server renders the island component itself, so its HTML is complete
 *   with JS off.
 * - lazy entries (`visible` / `interaction` / `idle`) take a `fallback`
 *   (real HTML); the browser renders the island over it when it wakes
 *   (client-only render; the click that woke it is replayed on the island's
 *   control with the same label).
 * - Props are JSON (`Json<P>`), serialized into the root element. Islands
 *   share state through page models (`usePageModel`), not props.
 *
 * **Nested** (`load`, inside a hydrated island only): a client-only widget
 * such as an editor, talking to the host island's model through `send`.
 * The server renders its `fallback`.
 *
 * Late hydration of server HTML (solidjs/solid#3845) has no spelling here:
 * hydrated islands always hydrate in the first pass, and every lazy one is a
 * client-only render.
 *
 * @example
 * ```tsx
 * <Island of={islands.planner} props={{ planId: "voltar-main" }} />
 * <Island of={islands.dpsChart} props={{ rows }} fallback={<DpsTable rows={rows} />} />
 * ```
 */
export const Island: {
    <P, W>(props: PageIslandProps<P, W>): SolidElement
    <P extends object, Msg = never>(
        props: NestedIslandProps<P, Msg>
    ): SolidElement
} = (
    props: PageIslandProps<unknown, 'load'> | NestedIslandProps<object, unknown>
): SolidElement =>
    'of' in props
        ? createComponent(PageIsland as (p: object) => SolidElement, props)
        : createComponent(NestedIsland as (p: object) => SolidElement, props)

/**
 * The document's island scripts: Solid's hydration bootstrap and the
 * island client entry (`src/entry-client.tsx`). Put it in the document
 * `<head>`. The kit's page renderer (`createPageRenderer`) removes both
 * from a whole (non-streamed) page that rendered no island, so such a page
 * ships no JS.
 */
export function IslandScripts(props: {
    /** The client entry's source path; the Solid plugin swaps in the built URL. */
    readonly entry: string
}): SolidElement {
    return (
        <>
            <HydrationScript />
            <script
                type="module"
                src={props.entry}
                async
                nonce={
                    (
                        getRequestEvent() as
                            | { readonly nonce?: string }
                            | undefined
                    )?.nonce
                }
            />
        </>
    )
}
