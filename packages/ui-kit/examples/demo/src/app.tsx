import { Badge, NavBar, Page, Stack } from '@alecsibilia/ui-kit/ui'
import {
    AppScope,
    createRoutePages,
    Island,
    Match,
    PageBoundary,
    usePageModel,
} from '@alecsibilia/ui-kit/view'

import { islands } from './islands.ts'
import {
    liveDemoHref,
    navItems,
    navMetaView,
    pagePresenceView,
    routeBadgeLabel,
    signInHref,
} from './models/shell.model.ts'
import { routePage } from './page-models/shell.page-model.ts'
import { routes } from './routes.ts'
import { agentSurface, siteSettings } from './site.ts'
import { ShellFooter } from './views/shell-footer.tsx'
import { ViewerBadge } from './views/shell-viewer-badge.tsx'

/**
 * The app root: static server HTML (`<AppScope>` renders everything inside
 * `<NoHydration>`). The browser never renders it: only the islands placed
 * here and in pages (`<Island of={islands.x}>`) hydrate. Pages come from
 * the route table (`routes.ts`), rendered on the server only.
 */
export default function App() {
    return (
        <AppScope site={siteSettings}>
            <Shell />
        </AppScope>
    )
}

/**
 * Nav bar (plain links: navigation is a full page load) + the current
 * route's page, with live presence for the page ("N people here": a lazy
 * island over the page's `page:<Route>` room). The route is a page model (`routePage`), so the nav island
 * (viewer badge on prerendered pages, the agent's navigation actions)
 * shares it. On SSR pages the nav is static HTML: a page with no other
 * island ships no JS.
 */
function Shell() {
    const [nav, sendNav] = usePageModel(routePage)
    const RoutePage = createRoutePages(routes)

    return (
        <Page>
            <NavBar
                brand="Solid 2.0 + Effect 4.2 Spike"
                brandHref={liveDemoHref(nav().paths)}
                variant="bar"
                items={navItems(nav())}
                meta={
                    <Match on={navMetaView(nav(), agentSurface)}>
                        {{
                            Static: () => (
                                <Stack direction="row" gap="xs" align="center">
                                    <Badge tone="neutral">
                                        {routeBadgeLabel(nav())}
                                    </Badge>
                                    <ViewerBadge
                                        signInHref={signInHref(nav())}
                                    />
                                </Stack>
                            ),
                            Island: () => (
                                <Island of={islands.navMeta} props={{}} />
                            ),
                        }}
                    </Match>
                }
            />
            <Match on={pagePresenceView(nav())}>
                {{
                    Room: (view) => (
                        <Island
                            of={islands.roomPresence}
                            props={{ room: view.room, testId: 'page-presence' }}
                        />
                    ),
                    None: () => null,
                }}
            </Match>
            <PageBoundary>
                <RoutePage
                    route={nav().route}
                    paths={nav().paths}
                    sendNav={sendNav}
                />
            </PageBoundary>
            <ShellFooter />
        </Page>
    )
}
