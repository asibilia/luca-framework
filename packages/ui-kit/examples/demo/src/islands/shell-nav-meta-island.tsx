import { Badge, Stack } from '@alecsibilia/ui-kit/ui'
import { AgentActions, Match, usePageModel } from '@alecsibilia/ui-kit/view'

import { navAgent, routeBadgeLabel, signInHref } from '../models/shell.model.ts'
import { routePage } from '../page-models/shell.page-model.ts'
import { ViewerBadge } from '../views/shell-viewer-badge.tsx'

/**
 * Island: the nav bar's right side. Who is looking (the `viewer` query;
 * deferred until hydration on prerendered pages) and the agent's
 * navigation actions. Shares the route page model with the static shell.
 */
export default function NavMetaIsland() {
    const [nav, sendNav] = usePageModel(routePage)
    return (
        <Stack direction="row" gap="xs" align="center">
            <Badge tone="neutral">{routeBadgeLabel(nav())}</Badge>
            <Match on={nav().viewer}>
                {{
                    Deferred: () => null,
                    Live: () => <ViewerBadge signInHref={signInHref(nav())} />,
                }}
            </Match>
            <AgentActions
                panel="nav"
                actions={navAgent}
                context={undefined}
                send={sendNav}
            />
        </Stack>
    )
}
