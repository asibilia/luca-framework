import {
    Grid,
    Header,
    LinkList,
    Stack,
    StackItem,
    StatTile,
    TabBar,
    Tabs,
} from '@alecsibilia/ui-kit/ui'
import { Island, type PageProps } from '@alecsibilia/ui-kit/view'

import { islands } from '../islands.ts'
import {
    accountLinks,
    demoSectionTabs,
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
 * Below the island, a `LinkList` of more pages, one `Grid` at two
 * container widths, and a phone-style `TabBar`
 * (plain links, fixed to the bottom, with its own spacer).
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
                items={demoSectionTabs(props.paths)}
            />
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
            <TabBar
                label="Phone tabs"
                variant="pill"
                items={phoneTabItems(props.paths)}
            />
        </Stack>
    )
}
