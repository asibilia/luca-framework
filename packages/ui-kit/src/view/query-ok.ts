import { isServer } from '@solidjs/web'
import {
    createComponent,
    createMemo,
    createProjection,
    Show,
    untrack,
    type Accessor,
    type Element as SolidElement,
} from 'solid-js'

import type { Result as ResultValue, Tagged } from '../logic/result.ts'

/** Render-time metadata passed to `<Query ok={(value, meta) => ...} />`. */
export interface QueryMeta {
    readonly isPending: Accessor<boolean>
}

type OkKind = 'view' | 'value' | null

interface ShowProps {
    readonly when: unknown
    readonly keyed?: boolean
    readonly children: SolidElement | ((value: never) => SolidElement)
}

const RenderShow = Show as unknown as (props: ShowProps) => SolidElement

function isPlainObject(value: unknown): value is object {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false
    }
    const proto = Object.getPrototypeOf(value)
    return proto === Object.prototype || proto === null
}

/**
 * Renders the success branch of a `<Query>`.
 *
 * Plain-object values (the normal case: a server function's record) are
 * passed to `ok` as a live, read-only store view (`createProjection` over the
 * result). `ok` runs ONCE per Ok mount; a refetch that lands a new value is
 * reconciled into the view (arrays keyed by `id`), so only the bindings that
 * read changed fields update. DOM identity, focus and local component state
 * inside `ok` survive refetches. The view's handle is stable even when the
 * root record's `id` changes (the projection swaps its root internally).
 *
 * Contract for `ok`, same as `<Match>` cases: read fields where they are
 * used (`stats.queueDepth` in JSX), do not destructure. A model seeded from
 * the value (`createModel({ init: initFrom(value) })`) gets a plain snapshot
 * (`createModel` snapshots its init).
 *
 * Server (SSR): `ok` is built once the value has landed and receives the
 * settled plain value, not the view (the server never refetches, and the
 * view is still a pending proxy at that point, so every field read would
 * throw and retry Solid's not-ready error). The view is still created, so
 * owner ids match the client's for hydration.
 *
 * Other values (primitives, arrays, class instances) cannot be viewed in
 * place, so `ok` re-runs with the new value when it changes (keyed).
 *
 * While the result is `Err` nothing renders here (the error branch does);
 * going Err -> Ok mounts `ok` again.
 *
 * @param result - The `<Query>`'s async result accessor (read under `<Loading>`).
 * @param ok - The app's success renderer.
 * @param meta - Render metadata (`isPending`).
 * @returns The success branch element.
 *
 * @example
 * ```ts
 * renderOkBranch(result, (value, meta) => props.ok(value, meta), meta);
 * ```
 */
export function renderOkBranch<T>(
    result: Accessor<ResultValue<T, Tagged>>,
    ok: (value: T, meta: QueryMeta) => SolidElement,
    meta: QueryMeta
): SolidElement {
    const kind = createMemo<OkKind>(() => {
        const current = result()
        if (current._tag !== 'Ok') return null
        return isPlainObject(current.value) ? 'view' : 'value'
    })

    // Typed loosely (`T` is unconstrained); only plain-object values reach it.
    const view = createProjection<Record<string, unknown>>(() => {
        const current = result()
        if (current._tag === 'Ok' && isPlainObject(current.value)) {
            return current.value as Record<string, unknown>
        }
        return undefined
    }, {})

    // The server renders once and never refetches, and its projection is
    // still a pending proxy when this branch first runs (its compute settles
    // after the async result does), so every field read in `ok` would throw
    // and retry Solid's not-ready error. Hand the server the settled plain
    // value instead. The projection is still created above on both builds,
    // so owner (hydration) ids and its serialized value stay aligned.
    const okValue = (): T => {
        if (!isServer) return view as unknown as T
        const current = result()
        return (current as { readonly _tag: 'Ok'; readonly value: T }).value
    }

    return [
        createComponent(RenderShow, {
            get when() {
                return kind() === 'view'
            },
            get children() {
                return untrack(() => ok(okValue(), meta))
            },
        }),
        createComponent(RenderShow, {
            get when() {
                const current = result()
                return kind() === 'value' && current._tag === 'Ok'
                    ? current
                    : null
            },
            keyed: true,
            children: (current: never) =>
                untrack(() =>
                    ok((current as { readonly value: T }).value, meta)
                ),
        }),
    ] as unknown as SolidElement
}
