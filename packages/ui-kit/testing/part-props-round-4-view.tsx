import {
    Avatar,
    Badge,
    BarChart,
    Disclosure,
    Header,
    Image,
    LinkList,
    List,
    ListItem,
    Notice,
    Stack,
    StickyBottomBar,
    Strong,
    Text,
} from '../src/ui/index.ts'

/** Every new part, prop and union member from #981 (round 4), for `part-props-round-4.test.ts`. */
export function PartPropsRound4View(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Text>
                Turn the <Strong testId="inline-strong">BLOCK</Strong> off and
                on again.
            </Text>
            <List testId="bullet-list">
                <ListItem testId="bullet-item">First bullet</ListItem>
                <ListItem>Second bullet</ListItem>
            </List>
            <List variant="numbered" testId="numbered-list">
                <ListItem>
                    Turn the <Strong>BLOCK</Strong> off.
                </ListItem>
                <ListItem>Restart the app.</ListItem>
            </List>
            <Stack gap="2xs">
                <Text>Tight line one</Text>
                <Text>Tight line two</Text>
            </Stack>
            <Header
                variant="plain"
                size="display"
                media={
                    <Avatar
                        initial="J"
                        label="Jonah's account"
                        size="lg"
                        testId="header-avatar"
                    />
                }
                title="Jonah"
                subtitle="jonah@example.com · only you see this"
            />
            <Notice
                tone="neutral"
                title="Heard from"
                description="A friend on the bus."
            />
            <Notice
                tone="neutral"
                announce="alert"
                title="Neutral alert"
                description="Announced explicitly."
            />
            <Disclosure summary="Default marker">
                <Text>Start marker body</Text>
            </Disclosure>
            <Disclosure summary="End marker" marker="end">
                <Text>End marker body</Text>
            </Disclosure>
            <Badge tone="danger" testId="badge-soft">
                Soft
            </Badge>
            <Badge tone="danger" variant="solid" testId="badge-danger-solid">
                3
            </Badge>
            <Badge tone="info" variant="solid" testId="badge-info-solid">
                New
            </Badge>
            <StickyBottomBar
                testId="bar-center-only"
                center={<Text>Centered</Text>}
            />
            <StickyBottomBar
                testId="bar-right-only"
                right={<Text>Right</Text>}
            />
            <StickyBottomBar
                testId="bar-full"
                fill="full"
                center={<Text>Full action</Text>}
            />
            <LinkList
                label="Season drops"
                items={[
                    {
                        id: 'pikachu',
                        href: '/drops/pikachu',
                        label: 'Pikachu',
                        hint: 'Spark',
                        icon: (
                            <Image
                                src="/pikachu.png"
                                alt=""
                                width={40}
                                height={40}
                            />
                        ),
                        badge: {
                            label: 'New',
                            tone: 'danger',
                            variant: 'solid',
                        },
                        testId: 'linked-drop',
                    },
                    {
                        id: 'eevee',
                        label: 'Eevee',
                        hint: 'Coming soon',
                        icon: (
                            <Image
                                src="/eevee.png"
                                alt=""
                                width={40}
                                height={40}
                                fallback="Eevee"
                            />
                        ),
                        testId: 'plain-drop',
                    },
                ]}
            />
            <LinkList
                label="All plain rows"
                items={[
                    { id: 'one', label: 'Row one', testId: 'only-plain-one' },
                    { id: 'two', label: 'Row two', hint: 'Quiet' },
                ]}
            />
            <BarChart
                variant="stat"
                stackBelow="none"
                max={200}
                items={[
                    {
                        id: 'hp',
                        label: 'HP',
                        value: 50,
                        max: 100,
                        valueText: '50 / 100',
                    },
                    {
                        id: 'atk',
                        label: 'Attack',
                        value: 100,
                        max: 0,
                        valueText: '100 / 200',
                    },
                    {
                        id: 'spd',
                        label: 'Speed',
                        value: 250,
                        max: 150,
                        valueText: '250 / 150',
                    },
                ]}
            />
        </section>
    )
}
