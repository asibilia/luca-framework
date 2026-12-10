import { Card, LinkButton, Notice } from '@alecsibilia/ui-kit/ui'
import type { PageProps } from '@alecsibilia/ui-kit/view'

import {
    liveDemoHref,
    type AppPaths,
    type Route,
    type RouteMsg,
} from '../models/shell.model.ts'

type NotFoundRoute = Extract<Route, { readonly _tag: 'NotFound' }>

/**
 * Rendered for any path missing from the route table (in the browser and
 * in dev; the Worker answers unknown paths with 404 before rendering). The
 * way home is a `LinkButton`: a real link, so it works with JS off.
 */
export default function NotFoundPage(
    props: PageProps<NotFoundRoute, AppPaths, RouteMsg>
) {
    return (
        <Card title="Page not found" tone="danger" testId="not-found-card">
            <Notice
                tone="warning"
                title="Nothing lives at this address"
                description="Use the navigation above, or go back to the live demo."
            />
            <LinkButton
                href={liveDemoHref(props.paths)}
                variant="primary"
                size="lg"
                fullWidth
                edge
                testId="not-found-home"
            >
                Back to the live demo
            </LinkButton>
        </Card>
    )
}
