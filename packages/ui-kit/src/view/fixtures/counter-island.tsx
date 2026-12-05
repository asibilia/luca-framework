/** A fixture island hydrated at load: JSON props only. */
export interface CounterIslandProps {
    readonly start: number
    readonly label: string
}

export default function CounterIsland(props: CounterIslandProps) {
    return (
        <p>
            {props.label}: {props.start}
        </p>
    )
}
