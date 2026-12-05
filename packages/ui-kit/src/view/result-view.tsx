/** @jsxImportSource @solidjs/web */

import type { Element as SolidElement } from 'solid-js'
import { Show } from 'solid-js'

import type {
    Result as ResultValue,
    TagHandlers,
    Tagged,
} from '../logic/result.ts'
import { matchTag } from '../logic/result.ts'

export interface ResultViewProps<T, E extends Tagged> {
    readonly of: ResultValue<T, E>
    readonly ok: (value: T) => SolidElement
    readonly error: TagHandlers<E, SolidElement>
}

/**
 * Renders a plain `Result<T, E>` with exhaustive per-tag error handlers.
 * Uses keyed `<Show>` branches so Solid tracks `props.of` reactively without
 * untracked top-level reads.
 */
export function Result<T, E extends Tagged>(
    props: ResultViewProps<T, E>
): SolidElement {
    return (
        <Show
            when={props.of._tag === 'Ok' ? props.of : null}
            keyed
            fallback={
                <Show
                    when={props.of._tag === 'Err' ? props.of.error : null}
                    keyed
                >
                    {(e) => matchTag(e, props.error)}
                </Show>
            }
        >
            {(success) => props.ok(success.value)}
        </Show>
    )
}
