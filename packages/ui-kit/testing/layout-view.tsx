import { Card, Grid, Stack, StackItem } from '../src/ui/index.ts'

/** Today's `Stack` props only: the markup is pinned in `layout-parts.test.ts`. */
export function ClassicStackView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <Stack direction="row" gap="md" align="center" justify="between">
            <span>a</span>
        </Stack>
    )
}

/**
 * The widened `Stack`, `StackItem`, `Grid columns="auto"`, a `Grid` with
 * each `minColumn` and a `warning` `Card`.
 */
export function LayoutPartsView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Stack
                direction="row"
                gap="xl"
                align="baseline"
                justify="around"
                wrap="nowrap"
                stackBelow="sm"
            >
                <StackItem grow="grow" shrink="none" basis="md">
                    <span>grows</span>
                </StackItem>
            </Stack>
            <Stack gap="none" wrap="wrap" justify="center" align="end">
                <span>column</span>
            </Stack>
            <Grid columns="auto">
                <span>tile</span>
            </Grid>
            <Grid columns={2} minColumn="sm">
                <span>small</span>
            </Grid>
            <Grid columns="auto" minColumn="lg">
                <span>large</span>
            </Grid>
            <Card tone="warning" title="Not on an account" testId="warning">
                <span>Claim it</span>
            </Card>
        </section>
    )
}
