import {
    createComponent,
    createMemo,
    Show,
    untrack,
    type Accessor,
    type Element as SolidElement,
} from 'solid-js'

import type { Tagged } from '../logic/result.ts'

/**
 * One render function per `_tag` of `T`. Exhaustive: a missing tag is a
 * TypeScript error, and each handler's parameter is narrowed to its variant.
 */
export type MatchCases<T extends Tagged> = {
    readonly [K in T['_tag']]: (
        value: Extract<T, { readonly _tag: K }>
    ) => SolidElement
}

export interface MatchProps<T extends Tagged> {
    /** The tagged value to switch on (a model field, store node, error, ...). */
    readonly on: T
    /** Exhaustive case object: `{ Tag: (v) => <View v={v} />, ... }`. */
    readonly children: MatchCases<T>
}

interface KeyedShowProps {
    readonly when: string
    readonly keyed: true
    readonly children: (activeTag: string) => SolidElement
}

/**
 * Builds a live, read-only view of `current()` narrowed to `tag`: every
 * property read goes through `current()`, so bindings inside the rendered
 * case update fine-grained when fields change, without re-running the case.
 *
 * While the value has `tag`, each read also records the property's value in
 * a per-key cache (top-level keys, seeded at creation). After the value moves
 * to another tag (the old case is being torn down, or a handler / async
 * callback of the old case runs late) reads answer from that cache, so stale
 * readers never observe another variant's shape. This matters for store
 * sources: `reconcile` updates a tagged object in place, so the "previous"
 * object is the same proxy and now carries the new variant's fields.
 * Nested objects are not snapshotted: a nested store node stays live.
 */
function createTagView<T extends Tagged>(current: Accessor<T>, tag: string): T {
    const cache = new Map<PropertyKey, unknown>()
    let keys: Array<string | symbol> = []
    const remember = (value: object): void => {
        keys = Reflect.ownKeys(value)
        for (const key of keys) cache.set(key, Reflect.get(value, key))
    }
    untrack(() => remember(current()))

    const live = (): object | undefined => {
        const value = current()
        return value._tag === tag ? value : undefined
    }

    return new Proxy({} as T, {
        get: (_target, key) => {
            const value = live()
            if (!value) return cache.get(key)
            const result = Reflect.get(value, key)
            cache.set(key, result)
            return result
        },
        has: (_target, key) => {
            const value = live()
            return value ? key in value : cache.has(key)
        },
        ownKeys: () => {
            const value = live()
            if (value) keys = Reflect.ownKeys(value)
            return [...keys]
        },
        getOwnPropertyDescriptor: (_target, key) => {
            const value = live()
            if (value) {
                const descriptor = Reflect.getOwnPropertyDescriptor(value, key)
                if (descriptor) cache.set(key, Reflect.get(value, key))
                return descriptor
                    ? { ...descriptor, configurable: true }
                    : undefined
            }
            return cache.has(key)
                ? {
                      value: cache.get(key),
                      writable: false,
                      enumerable: true,
                      configurable: true,
                  }
                : undefined
        },
        set: () => false,
        deleteProperty: () => false,
    })
}

/**
 * Exhaustive, fine-grained `_tag` switch for views.
 *
 * ```tsx
 * <Match on={plan().availability}>{{
 *   Available: () => <PlannerEditor ... />,
 *   Blocked: (b) => <BlockedPanel blocked={b} />,
 * }}</Match>
 * ```
 *
 * Performance contract (built on `createMemo` + keyed `<Show>`):
 * - a case function runs only when `on._tag` changes (the tag is a memo, so
 *   equal tags never re-trigger);
 * - when other fields change within the same tag, the case is NOT re-run and
 *   its DOM is kept: the handler receives a live view whose property reads
 *   are reactive, so only the bindings that read the changed fields update.
 *   Destructuring the parameter (`({ detail }) => ...`, or `const { detail }
 *   = v` in a case body) reads once and loses those updates; pass the value
 *   through and read `v.detail`. App code is held to this by the
 *   no-destructure rule in the lint plugin (`ui-kit/no-logic-in-jsx`, `ui-kit/no-destructure-props`).
 *
 * Works identically on the server (SSR renders the matching case once).
 */
export function Match<T extends Tagged>(props: MatchProps<T>): SolidElement {
    const current = createMemo(() => props.on)
    const tag = createMemo(() => current()._tag)

    return createComponent(Show as (p: KeyedShowProps) => SolidElement, {
        get when() {
            return tag()
        },
        keyed: true,
        children: (activeTag: string) =>
            untrack(() => {
                const cases = props.children as unknown as Record<
                    string,
                    ((value: T) => SolidElement) | undefined
                >
                const render = cases[activeTag]
                if (!render) {
                    throw new Error(
                        `<Match> has no case for tag "${activeTag}"`
                    )
                }
                return render(createTagView(current, activeTag))
            }),
    })
}
