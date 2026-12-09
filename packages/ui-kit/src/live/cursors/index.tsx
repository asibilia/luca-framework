/** @jsxImportSource @solidjs/web */

import { isServer } from '@solidjs/web'
/**
 * `<LiveCursors room>`: the kit's live cursor overlay, an island part
 * (`@alecsibilia/ui-kit/live/cursors`). Its default export is the island component,
 * so an app adds cursors to a route with one island table entry and a
 * one-line island module:
 *
 * ```ts
 * // src/islands.ts (hydrated at load: the server renders an empty overlay)
 * liveCursors: { wake: "load", load: () => import("./features/presence/live-cursors-island.tsx") },
 * // live-cursors-island.tsx
 * export { default } from "@alecsibilia/ui-kit/live/cursors";
 * // the page (static):
 * <CursorSurface>
 *   ...the page...
 *   <Island of={islands.liveCursors} props={{ room: planRoomOf(route) }} />
 * </CursorSurface>
 * ```
 *
 * Why hydrated, not a lazy wake: hydrating an empty overlay in the page's
 * one pass is measured free; a lazy (`idle`) client render costs ~5 ms of
 * main thread at 4x CPU throttle (`packages/ui-kit/docs/ui-kit-live-rooms.md`, "Client").
 *
 * Opt-in per room type: `room` must be a {@link CursorRoomRef} (a room type
 * declared with `cursors: true`), so a room without cursors is a type
 * error; the room's `welcome` frame says the same at runtime.
 *
 * The overlay covers the nearest `[data-live-cursors-surface]` ancestor
 * (`@alecsibilia/ui-kit/ui` `<CursorSurface>`), reports this viewer's pointer over it and
 * draws the others'. It shares the room's one socket with the page's
 * `presence(...)` subscriptions. Cursor data never becomes a Message
 * (`cursor-engine.ts`).
 */
import {
    For,
    onCleanup,
    onSettled,
    untrack,
    type Element as SolidElement,
} from 'solid-js'

import { createCursorEngine } from './cursor-engine.ts'

import { useKitScope } from '../../view/app-scope.ts'
import type { CursorRoomRef } from '../protocol.ts'

export interface LiveCursorsProps {
    /** A room whose type declares `cursors: true`. */
    readonly room: CursorRoomRef
    /** Client send cap in ms (default 50: at most 20 frames/s while moving). */
    readonly sendEveryMs?: number
}

/** The attribute that marks the surface cursors are drawn over. */
export const CURSOR_SURFACE_ATTR = 'data-live-cursors-surface'

export function LiveCursors(props: LiveCursorsProps): SolidElement {
    const scope = useKitScope()
    const engine = createCursorEngine(untrack(() => props.sendEveryMs))
    let overlay: SVGSVGElement | undefined

    onSettled(() => {
        if (isServer || !scope || !overlay) return
        if (!props.room.cursors) {
            console.error(
                `[LiveCursors] room "${props.room.id}" does not declare cursors: true`
            )
            return
        }
        const layer = overlay
        const surface =
            layer.closest<HTMLElement>(`[${CURSOR_SURFACE_ATTR}]`) ??
            layer.parentElement
        if (!surface) return
        const handle = scope.rooms().acquire(props.room.path)
        engine.attach(handle.send)
        const welcome = handle.welcome()
        if (welcome) engine.onFrame(welcome)
        const known = handle.presence()
        if (known) engine.onFrame(known)
        handle.onFrame(engine.onFrame)
        handle.onStatus(engine.onStatus)

        const onMove = (event: PointerEvent) => {
            const rect = surface.getBoundingClientRect()
            if (rect.width <= 0) return
            engine.move(
                (event.clientX - rect.left) / rect.width,
                event.clientY - rect.top
            )
        }
        const onLeave = () => engine.leave()
        const onVisibility = () =>
            engine.setHidden(document.visibilityState === 'hidden')
        const resize = new ResizeObserver((entries) => {
            const box = entries[0]?.contentRect
            if (box) engine.setWidth(box.width)
        })
        engine.setWidth(surface.getBoundingClientRect().width)
        onVisibility()
        resize.observe(surface)
        surface.addEventListener('pointermove', onMove, { passive: true })
        surface.addEventListener('pointerleave', onLeave, { passive: true })
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
            surface.removeEventListener('pointermove', onMove)
            surface.removeEventListener('pointerleave', onLeave)
            document.removeEventListener('visibilitychange', onVisibility)
            resize.disconnect()
            engine.dispose()
            handle.release()
        }
    })

    onCleanup(() => engine.dispose())

    return (
        <svg
            class="ui-live-cursors"
            aria-hidden="true"
            data-live-cursors={props.room.id}
            data-cursor-count={engine.ids().length}
            ref={(el: SVGSVGElement) => {
                overlay = el
            }}
        >
            <For each={engine.ids()} keyed={(id: string) => id}>
                {(id) => (
                    <g
                        class="ui-live-cursor"
                        data-cursor-peer={id()}
                        transform={engine.transformOf(id())}
                        opacity={engine.opacityOf(id())}
                    >
                        <path
                            class="ui-live-cursor__pointer"
                            d="M0 0 L0 12 L3.5 9 L7 14 L8.8 13 L5.4 8 L10 8 Z"
                            fill={engine.pointerFillOf(id())}
                        />
                        <rect
                            class="ui-live-cursor__pill"
                            x="10"
                            y="10"
                            rx="6"
                            height="18"
                            width={engine.labelWidthOf(id())}
                            fill={engine.labelFillOf(id())}
                        />
                        <text class="ui-live-cursor__label" x="16" y="22.5">
                            {engine.nameOf(id())}
                        </text>
                    </g>
                )}
            </For>
        </svg>
    )
}

/** The island module's component (`@alecsibilia/ui-kit/live/cursors` default export). */
export default function LiveCursorsIsland(
    props: LiveCursorsProps
): SolidElement {
    return <LiveCursors room={props.room} sendEveryMs={props.sendEveryMs} />
}
