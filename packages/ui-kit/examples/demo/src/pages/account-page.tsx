import {
    Avatar,
    BarChart,
    Bleed,
    Card,
    ChoiceTiles,
    Disclosure,
    Grid,
    Header,
    Icon,
    Link,
    LinkButton,
    LinkList,
    Notice,
    Popover,
    SegmentedControl,
    StatusDot,
    Stack,
    StackItem,
    StatTile,
    TabBar,
    Tabs,
    Text,
} from '@alecsibilia/ui-kit/ui'
import { Island, type PageProps } from '@alecsibilia/ui-kit/view'

import { islands } from '../islands.ts'
import {
    accountHref,
    accountLinks,
    demoChipTabs,
    demoSectionTabs,
    demoStatBars,
    liveDemoHref,
    phoneTabItems,
    type AppPaths,
    type Route,
    type RouteMsg,
} from '../models/shell.model.ts'

type AccountRoute = Extract<Route, { readonly _tag: 'Account' }>

/**
 * `/account` (`auth: "required"`: the Worker redirects to sign-in before
 * rendering when there is no session). Static HTML around the account
 * island (data from the protected `account` query, writes through
 * protected mutations; forms work with JS off). In the "account"
 * client-navigation section with `/sign-in`: signing in swaps to this page
 * in place; links to the rest of the app are full loads. The page head is
 * a plain, display `Header`: a back link, an eyebrow, the title, a lede.
 * Below the island: count chips (one unlinked, its count 0), a `warning`
 * `Card` with a `dashed` `LinkButton`, a `plain` `Link` row with an icon
 * `Popover`, `stat` bars, a `LinkList` of more
 * pages (one row with a badge, one with no chevron), one `Grid` at two
 * container widths, a `Grid` with a small `minColumn`, and a phone-style
 * `TabBar` (plain links, fixed to the bottom, with its own spacer). A
 * `muted` `Card` shows `Text`'s sizes and status variants, a quiet
 * `danger` `Notice` with an icon, a `Disclosure`, a `track`
 * `SegmentedControl` and `ChoiceTiles` with a full-width tile; a `Bleed`
 * notice reaches the page column's edges.
 */
export default function AccountPage(
    props: PageProps<AccountRoute, AppPaths, RouteMsg>
) {
    return (
        <Stack gap="lg">
            <Header
                variant="plain"
                size="display"
                back={{ href: liveDemoHref(props.paths), label: 'Live demo' }}
                eyebrow="Protected route"
                title="Account"
                subtitle="SSR only with a session, data from a protected query, writes through protected mutations."
            />
            <Tabs
                label="Demo sections"
                variant="underline"
                overflow="scroll"
                items={demoSectionTabs(props.paths)}
            />
            <Island of={islands.account} props={{}} />
            <Tabs
                label="Jump to"
                variant="chips"
                items={demoChipTabs(props.paths)}
            />
            <Card tone="warning" title="Not on an account" testId="unclaimed">
                <Stack gap="sm">
                    <Text variant="muted">
                        This device isn't linked to anyone yet.
                    </Text>
                    <LinkButton
                        href={accountHref(props.paths)}
                        variant="dashed"
                        fullWidth
                        testId="add-device"
                    >
                        <Icon name="plus" />
                        Add a device
                    </LinkButton>
                </Stack>
            </Card>
            {/* A whole row as one plain link, and its options behind an icon. */}
            <Stack direction="row" gap="sm" align="center">
                <StackItem grow="grow">
                    <Link
                        href={accountHref(props.paths)}
                        variant="plain"
                        testId="trainer-row"
                    >
                        <Stack direction="row" gap="sm" align="center">
                            <Avatar initial="L" label="Lyra" size="sm" />
                            <StatusDot tone="online" label="Online now" />
                            <Stack gap="none">
                                <Text variant="strong">Lyra</Text>
                                <Text variant="subtle">
                                    3 badges, last seen today
                                </Text>
                            </Stack>
                        </Stack>
                    </Link>
                </StackItem>
                <Popover
                    label="Options for Lyra"
                    trigger={{ icon: 'more-vertical' }}
                >
                    <Text>Trade, or hide Lyra.</Text>
                </Popover>
            </Stack>
            <Card
                tone="muted"
                title="Got a device of your own?"
                testId="parts-card"
            >
                <Stack gap="sm">
                    <Text size="lg" variant="strong">
                        Lyra's binder
                    </Text>
                    <Text size="sm" variant="muted">
                        Friend code, tap to copy
                    </Text>
                    <Text size="xs" variant="mono">
                        1234-5678-9012
                    </Text>
                    <Text variant="danger">Invite expired</Text>
                    <Text variant="warning">An update is waiting</Text>
                    <Text variant="success">Saved</Text>
                    <Notice
                        tone="danger"
                        announce="none"
                        icon="warning"
                        title="Mighty Pokemon"
                        description="It can't be traded."
                    />
                    <Disclosure summary="What changed?">
                        <Text>New tokens for every part's look.</Text>
                    </Disclosure>
                    <SegmentedControl
                        label="Balance"
                        name="balance"
                        value="easy"
                        variant="track"
                        options={[
                            { value: 'easy', label: 'Easy' },
                            { value: 'normal', label: 'Normal' },
                            { value: 'hard', label: 'Hard' },
                        ]}
                    />
                    <ChoiceTiles
                        label="Daily vote"
                        name="vote"
                        value={undefined}
                        optional="Optional"
                        options={[
                            { value: 'red', label: 'Red' },
                            { value: 'blue', label: 'Blue' },
                            {
                                value: 'none',
                                label: 'None of these',
                                span: 'full',
                            },
                        ]}
                    />
                </Stack>
            </Card>
            <Bleed>
                <Notice
                    tone="info"
                    icon="info"
                    title="Edge to edge"
                    description="A Bleed reaches the page column's edges."
                />
            </Bleed>
            <Card title="Base stats">
                <BarChart variant="stat" max={255} items={demoStatBars()} />
            </Card>
            <LinkList label="More pages" items={accountLinks(props.paths)} />
            {/* One Grid at two container widths: a narrow side and a wide one (a column below `md`). */}
            <Stack direction="row" gap="lg" align="start" stackBelow="md">
                <StackItem basis="sm" shrink="none">
                    <Grid columns={2}>
                        <StatTile
                            label="Narrow"
                            value="1 column"
                            hint="12rem wide"
                        />
                        <StatTile
                            label="Same grid"
                            value="columns={2}"
                            hint="By its container"
                        />
                    </Grid>
                </StackItem>
                <StackItem grow="grow">
                    <Grid columns={2}>
                        <StatTile
                            label="Wide"
                            value="2 columns"
                            hint="The rest of the row"
                        />
                        <StatTile
                            label="Same grid"
                            value="columns={2}"
                            hint="By its container"
                        />
                    </Grid>
                </StackItem>
            </Stack>
            {/* A denser grid: its columns may be as narrow as --ui-grid-min-column-sm. */}
            <Grid columns={4} minColumn="sm">
                <StatTile label="Gear" value="6" />
                <StatTile label="Stats" value="2" />
                <StatTile label="Trades" value="0" />
                <StatTile label="Rooms" value="1" />
            </Grid>
            <TabBar
                label="Phone tabs"
                variant="pill"
                items={phoneTabItems(props.paths)}
            />
        </Stack>
    )
}
