import { Header, Stack } from '@alecsibilia/ui-kit/ui'
import { Island, type PageProps } from '@alecsibilia/ui-kit/view'

import { islands } from '../islands.ts'
import {
    liveDemoHref,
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
            <Island of={islands.account} props={{}} />
        </Stack>
    )
}
