import { Badge, Link } from '@alecsibilia/ui-kit/ui'
import { Match, Query } from '@alecsibilia/ui-kit/view'

import { viewerLabel } from '../models/account.model.ts'
import { accountQueries } from '../queries/account.queries.ts'

/**
 * Who is looking, in the nav bar: the `viewer` query (personal, never
 * shared-cached; refetched by every sign-in / sign-out / rename). Part of
 * the nav island.
 */
export function ViewerBadge(props: { readonly signInHref: string }) {
    return (
        <Query
            query={accountQueries.viewer}
            pending={<Badge tone="neutral">...</Badge>}
            ok={(viewer) => (
                <Match on={viewer}>
                    {{
                        Anonymous: () => (
                            <Link href={props.signInHref} testId="nav-sign-in">
                                Sign in
                            </Link>
                        ),
                        SignedIn: (signedIn) => (
                            <Badge tone="success">
                                {viewerLabel(signedIn)}
                            </Badge>
                        ),
                    }}
                </Match>
            )}
        />
    )
}
