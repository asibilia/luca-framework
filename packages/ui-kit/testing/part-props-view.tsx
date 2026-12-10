import {
    Bleed,
    Card,
    ChoiceTiles,
    FilterBar,
    LinkList,
    Notice,
    SegmentedControl,
    TabBar,
    Tabs,
    Text,
} from '../src/ui/index.ts'

/** Every prop #973 adds to a `/ui` part, for `part-props.test.ts`. */
export function PartPropsView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Text size="xs" testId="text-xs">
                Friend code
            </Text>
            <Text size="sm" testId="text-sm">
                Footer
            </Text>
            <Text size="md" testId="text-md">
                Body
            </Text>
            <Text size="lg" variant="strong" testId="text-lg">
                Lyra
            </Text>
            <Text variant="danger" testId="text-danger">
                Expired
            </Text>
            <Text variant="warning" testId="text-warning">
                Update waiting
            </Text>
            <Text variant="success" testId="text-success">
                Saved
            </Text>
            <Notice tone="success" icon="swap" title="Swapped" />
            <Notice tone="danger" announce="none" title="Mighty" />
            <Notice tone="danger" title="Failed" />
            <Notice tone="info" announce="alert" title="Heads up" />
            <Card tone="muted" title="Got a BLOCK?" testId="muted-card">
                <Text>Ask for one.</Text>
            </Card>
            <Bleed>
                <Text>Edge to edge</Text>
            </Bleed>
            <LinkList
                label="More"
                items={[
                    {
                        id: 'game',
                        href: '/game',
                        label: 'Game',
                        badge: { label: 'Update', tone: 'danger' },
                    },
                    {
                        id: 'help',
                        href: '/help',
                        label: 'Help',
                        trailing: 'none',
                    },
                ]}
            />
            <ChoiceTiles
                label="Vote"
                name="vote"
                value={undefined}
                options={[
                    { value: 'a', label: 'A' },
                    { value: 'b', label: 'B' },
                    { value: 'none', label: 'None of these', span: 'full' },
                ]}
            />
            <SegmentedControl
                label="Balance"
                name="balance"
                value="easy"
                variant="track"
                options={[
                    { value: 'easy', label: 'Easy' },
                    { value: 'hard', label: 'Hard' },
                ]}
                testId="track"
            />
            <SegmentedControl
                label="Plain"
                name="plain"
                value="a"
                options={[{ value: 'a', label: 'A' }]}
                testId="chips"
            />
            <Tabs
                label="Party tabs"
                variant="chips"
                items={[
                    {
                        id: 'party',
                        href: '?show=party',
                        label: 'Party',
                        active: 'Active',
                        count: 6,
                    },
                    {
                        id: 'box',
                        href: '?show=box',
                        label: 'Box',
                        active: 'Inactive',
                    },
                ]}
            />
            <FilterBar
                label="Filters"
                items={[
                    {
                        id: 'shiny',
                        label: 'Shiny',
                        count: 2,
                        active: 'Inactive',
                        onSelect: () => {},
                    },
                ]}
            />
            <TabBar
                label="Phone"
                items={[
                    {
                        id: 'trade',
                        href: '/trade',
                        label: 'Trade',
                        icon: 'swap',
                        active: 'Inactive',
                        badge: '2',
                    },
                ]}
            />
        </section>
    )
}
