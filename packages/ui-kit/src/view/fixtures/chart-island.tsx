/** A fixture client-only island (woken by interaction over its fallback). */
export interface ChartIslandProps {
    readonly values: readonly number[]
}

export default function ChartIsland(props: ChartIslandProps) {
    return <p>{props.values.join(',')}</p>
}
