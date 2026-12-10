import { Avatar, Badge, BarChart, Header, StatusDot } from '../src/ui/index.ts'

/** Today's `Header` props only: its markup is pinned in `layout.test.ts`. */
export function ClassicHeaderView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <Header
            title="Plans"
            subtitle="All of them"
            badges={<Badge tone="info">3</Badge>}
            actions="Act"
        />
    )
}

/** A plain, display page head with every new prop. */
export function PageHeadView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <Header
            variant="plain"
            size="display"
            back={{ href: '/trainers', label: 'Trainers' }}
            eyebrow="Step 2 of 3"
            title="Pick a starter"
            subtitle="You can change it later."
        />
    )
}

/**
 * Avatars, status dots, a strong badge and stat
 * bars, for `display-parts.test.ts`.
 */
export function DisplayPartsView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Avatar initial="a" label="Your account" size="sm" testId="plain" />
            <Avatar
                initial="lb"
                label="Lyra's account"
                size="xl"
                variant="square"
                href="/account"
                testId="linked"
            />
            <StatusDot tone="online" testId="on">
                Online now
            </StatusDot>
            <StatusDot tone="offline" testId="off">
                Not seen yet
            </StatusDot>
            <Badge tone="strong" testId="owner">
                Owner
            </Badge>
            <StatusDot tone="online" label="Online now" testId="dot-only" />
            <BarChart
                variant="stat"
                max={255}
                items={[
                    { id: 'hp', label: 'HP', value: 45, valueText: '45 / 255' },
                    { id: 'atk', label: 'Attack', value: 49 },
                ]}
            />
        </section>
    )
}

/** Today's `BarChart` props only: its markup is pinned in `display-parts.test.ts`. */
export function ClassicBarChartView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <BarChart
            max={100}
            items={[{ id: 'a', label: 'Haste', value: 50, unit: '%' }]}
        />
    )
}
