import { Card, Header, Stack, Text } from '@alecsibilia/ui-kit/ui'
import { Island, type PageProps } from '@alecsibilia/ui-kit/view'

import { islands } from '../islands.ts'
import { signInNextHref } from '../models/account.model.ts'
import type { AppPaths, Route, RouteMsg } from '../models/shell.model.ts'

type SignInRoute = Extract<Route, { readonly _tag: 'SignIn' }>

/**
 * `/sign-in?next=...`: static HTML around the sign-in form island. Works
 * without JS (the form posts; the server redirects) and with JS (the island).
 */
export default function SignInPage(
    props: PageProps<SignInRoute, AppPaths, RouteMsg>
) {
    return (
        <Stack gap="lg">
            <Header
                title="Sign in"
                subtitle="Demo sign-in: pick a display name. A session cookie (HttpOnly, D1-backed) is set; no password."
            />
            <Card title="Who are you?" testId="sign-in-card">
                <Island
                    of={islands.signIn}
                    props={{
                        next: signInNextHref(props.route, props.paths),
                    }}
                />
                <Text variant="subtle">
                    The same form runs with JS off: it posts to the signIn
                    server function and the server answers with a redirect.
                </Text>
            </Card>
        </Stack>
    )
}
