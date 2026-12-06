import { Header, Stack } from '@alecsibilia/ui-kit/ui'
import { Island } from '@alecsibilia/ui-kit/view'

import { islands } from '../islands.ts'

/**
 * `/account` (`auth: "required"`: the Worker redirects to sign-in before
 * rendering when there is no session). Static HTML around the account
 * island (data from the protected `account` query, writes through
 * protected mutations; forms work with JS off). In the "account"
 * client-navigation section with `/sign-in`: signing in swaps to this page
 * in place; links to the rest of the app are full loads.
 */
export default function AccountPage() {
    return (
        <Stack gap="lg">
            <Header
                title="Account"
                subtitle="A protected route: SSR only with a session, data from a protected query, writes through protected mutations."
            />
            <Island of={islands.account} props={{}} />
        </Stack>
    )
}
