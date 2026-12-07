/**
 * A small view for the view-test helper tests: a button that counts, two
 * buttons with the same name (to test an ambiguous query), a labelled
 * textarea and a labelled select.
 */
export interface CounterState {
    readonly count: number
    readonly note: string
    readonly size: string
}

export type CounterMsg =
    | { readonly _tag: 'Incremented' }
    | { readonly _tag: 'Removed'; readonly row: number }
    | { readonly _tag: 'NoteTyped'; readonly value: string }
    | { readonly _tag: 'SizeChosen'; readonly value: string }

export function CounterView(props: {
    readonly state: CounterState
    readonly send: (msg: CounterMsg) => void
}) {
    return (
        <section>
            <h2>Counter</h2>
            <p>Count: {props.state.count}</p>
            <button
                type="button"
                onClick={() => props.send({ _tag: 'Incremented' })}
            >
                Add one
            </button>
            <button
                type="button"
                onClick={() => props.send({ _tag: 'Removed', row: 1 })}
            >
                Remove
            </button>
            <button
                type="button"
                onClick={() => props.send({ _tag: 'Removed', row: 2 })}
            >
                Remove
            </button>
            <label>
                Note
                <textarea
                    value={props.state.note}
                    onInput={(e) =>
                        props.send({
                            _tag: 'NoteTyped',
                            value: e.currentTarget.value,
                        })
                    }
                />
            </label>
            <label>
                Size
                <select
                    onChange={(e) =>
                        props.send({
                            _tag: 'SizeChosen',
                            value: e.currentTarget.value,
                        })
                    }
                >
                    <option value="small">Small</option>
                    <option value="large">Large</option>
                </select>
            </label>
        </section>
    )
}
