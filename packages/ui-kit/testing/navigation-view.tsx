import {
    FilterBar,
    Link,
    LinkList,
    NavBar,
    TabBar,
    Tabs,
    type Selection,
} from '../src/ui/index.ts'

const tab = (id: string, active: Selection, count?: number) => ({
    id,
    href: `?tab=${id}`,
    label: id,
    active,
    ...(count === undefined ? {} : { count }),
})

/** Today's `NavBar` and `Tabs` props only, for the markup pins. */
export function ClassicNavigationView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <NavBar
                brand="Kit"
                items={[{ id: 'a', href: '/a', label: 'A', active: 'Active' }]}
            />
            <Tabs label="Sections" items={[tab('one', 'Active')]} />
        </section>
    )
}

/** Every new navigation prop and part, for `navigation.test.ts`. */
export function NavigationView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <NavBar
                brand="Heroes"
                brandHref="/"
                logo={<svg data-testid="logo" />}
                variant="bar"
                items={[]}
            />
            <Tabs
                label="Admin sections"
                variant="underline"
                overflow="scroll"
                items={[tab('invites', 'Active', 3), tab('blocks', 'Inactive')]}
            />
            <Tabs
                label="Whose"
                variant="segmented"
                items={[tab('everyone', 'Active'), tab('mine', 'Inactive')]}
            />
            <Tabs
                label="Show"
                variant="chips"
                items={[
                    tab('party', 'Inactive', 6),
                    tab('shinies', 'Active', 2),
                ]}
            />
            <Tabs
                label="Trades"
                variant="chips"
                focusId="trades"
                onSelect={() => {}}
                items={[
                    { id: 'none', label: 'Wanted', active: 'Active', count: 0 },
                    tab('offers', 'Inactive', 4),
                ]}
            />
            <FilterBar label="Kinds" items={[]} />
            <LinkList
                label="More"
                items={[
                    {
                        id: 'settings',
                        href: '/settings',
                        label: 'Settings',
                        icon: 'settings',
                        hint: 'Theme and account',
                    },
                    { id: 'help', href: '/help', label: 'Help' },
                ]}
            />
            <TabBar
                label="Main"
                items={[
                    {
                        id: 'home',
                        href: '/',
                        label: 'Binder',
                        icon: 'book',
                        active: 'Inactive',
                    },
                    {
                        id: 'trade',
                        href: '/trade',
                        label: 'Trade',
                        icon: 'swap',
                        active: 'Active',
                        badge: '2',
                    },
                    {
                        id: 'more',
                        href: '/more',
                        label: 'More',
                        icon: <svg data-testid="own-icon" />,
                        active: 'Inactive',
                    },
                ]}
            />
        </section>
    )
}

/** A `TabBar` with no active item. */
export function IdleTabBarView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <TabBar
            label="Main"
            items={[
                {
                    id: 'home',
                    href: '/',
                    label: 'Home',
                    icon: 'home',
                    active: 'Inactive',
                },
            ]}
        />
    )
}

/** A default `Link` (markup pinned) and a `plain` one wrapping a row. */
export function LinkView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Link href="/a">A</Link>
            <Link href="/trainers/lyra" variant="plain" testId="row">
                <strong>Lyra</strong>
            </Link>
        </section>
    )
}
