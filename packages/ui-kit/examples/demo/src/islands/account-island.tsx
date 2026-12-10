import {
    Avatar,
    Badge,
    Card,
    ChoiceTiles,
    Grid,
    Image,
    Notice,
    Spinner,
    Stack,
    StatTile,
    StatusDot,
    StickyBottomBar,
} from '@alecsibilia/ui-kit/ui'
import {
    createModel,
    Form,
    FormCodeField,
    FormField,
    FormSubmit,
    Query,
    usePageModel,
} from '@alecsibilia/ui-kit/view'

import { createAccountCommands } from '../commands/account.commands.ts'
import { ThemeSwatch } from '../components/theme-swatch.component.tsx'
import {
    initialAccountModel,
    accountAvatarLabel,
    accountInitial,
    memberSinceLabel,
    sessionEndsLabel,
    signOutNext,
    THEME_OPTIONS,
    updateAccount,
    type AccountModel,
    type AccountMsg,
} from '../models/account.model.ts'
import type { AppPaths } from '../models/shell.model.ts'
import { accountMutations } from '../mutations/account.mutations.ts'
import { routePage } from '../page-models/shell.page-model.ts'
import { accountQueries } from '../queries/account.queries.ts'
import type { Account } from '../schemas/account.schema.ts'

function AccountCard(props: {
    readonly account: Account
    readonly state: AccountModel
    readonly send: (msg: AccountMsg) => void
    readonly paths: AppPaths
}) {
    return (
        <Card
            title={props.account.display_name}
            testId="account-card"
            badge={<Badge tone="success">Signed in</Badge>}
        >
            <Stack direction="row" gap="md" align="center">
                <Avatar
                    initial={accountInitial(props.account)}
                    label={accountAvatarLabel(props.account)}
                    size="lg"
                    testId="account-avatar"
                />
                <Avatar
                    initial={accountInitial(props.account)}
                    label="Your account, small"
                    size="sm"
                    variant="square"
                />
                <StatusDot tone="online" testId="account-status">
                    Online now
                </StatusDot>
                <Badge tone="strong">Owner</Badge>
            </Stack>
            <Grid columns={3}>
                <StatTile
                    label="User"
                    value={props.account.user_id}
                    hint="From the protected account query"
                />
                <StatTile
                    label="Joined"
                    value={memberSinceLabel(props.account)}
                    hint="Demo user"
                />
                <StatTile
                    label="Session"
                    value={sessionEndsLabel(props.account)}
                    hint="Server-side expiry"
                />
            </Grid>
            <Form
                mutation={accountMutations.updateDisplayName}
                status={props.state.rename}
                success={<Notice tone="success" title="Display name saved" />}
                testId="rename-form"
                onSubmit={(fields) =>
                    props.send({ _tag: 'RenameSubmitted', fields })
                }
            >
                <FormField
                    name="display_name"
                    label="Display name"
                    initial={props.account.display_name}
                    autocomplete="nickname"
                    testId="rename-name"
                />
                <FormSubmit pendingLabel="Saving..." testId="rename-submit">
                    Save name
                </FormSubmit>
            </Form>
            <Form
                mutation={accountMutations.signOut}
                status={props.state.signOut}
                next={signOutNext(props.paths)}
                testId="sign-out-form"
                onSubmit={() =>
                    props.send({
                        _tag: 'SignOutSubmitted',
                        next: signOutNext(props.paths),
                    })
                }
            >
                <FormSubmit
                    variant="danger"
                    pendingLabel="Signing out..."
                    testId="sign-out-submit"
                >
                    Sign out
                </FormSubmit>
            </Form>
            <Form
                mutation={accountMutations.setTheme}
                status={props.state.theme}
                success={<Notice tone="success" title="Theme saved" />}
                testId="theme-form"
                onSubmit={(fields) =>
                    props.send({ _tag: 'ThemeSubmitted', fields })
                }
            >
                <ChoiceTiles
                    label="Theme"
                    name="theme"
                    value={props.state.themeChoice}
                    options={THEME_OPTIONS}
                    columns={3}
                    testId="theme-choice"
                    onChange={(value) =>
                        props.send({ _tag: 'ThemeChosen', value })
                    }
                />
                <FormSubmit pendingLabel="Saving..." testId="theme-submit">
                    Save theme
                </FormSubmit>
            </Form>
            <ThemeSwatch label="Accent and brand colors" />
            <Stack direction="row" gap="md" align="center">
                {/* A picture that is not there: the panel and label, never a broken icon. */}
                <Image
                    src="/missing-device-art.png"
                    alt="Your device"
                    width={96}
                    height={72}
                    fallback="Device"
                />
                {/* No picture at all: the panel alone, no request. */}
                <Image
                    alt="No picture yet"
                    width={96}
                    height={72}
                    fallback="No picture"
                />
            </Stack>
            <Form
                mutation={accountMutations.linkDevice}
                status={props.state.linkDevice}
                success={
                    <Notice tone="success" icon="check" title="Device linked" />
                }
                errorTitle={{
                    ValidationFailed: "That code didn't work",
                    Unexpected: "Couldn't reach the device",
                }}
                testId="link-device-form"
                onSubmit={(fields) =>
                    props.send({ _tag: 'LinkDeviceSubmitted', fields })
                }
            >
                <FormCodeField
                    name="code"
                    label="Code on your device"
                    length={8}
                    groups={[4, 4]}
                    hint="Demo: the pretend device shows DEMO-2026. Paste it, dash and all."
                    testId="link-device-code"
                />
                <StickyBottomBar
                    center={
                        <FormSubmit
                            pendingLabel="Linking..."
                            variant="success"
                            testId="link-device-submit"
                        >
                            Link device
                        </FormSubmit>
                    }
                />
            </Form>
        </Card>
    )
}

/**
 * Island: the account (protected `account` query) with its rename,
 * sign-out, light/dark/auto theme (`ChoiceTiles`) and link-a-device
 * (`FormCodeField`) forms, and two `Image` fallbacks (a missing picture,
 * and none). Without a session (signed out in another tab) the query
 * fails with `Unauthorized` and the kit's default case links to sign-in.
 */
export default function AccountIsland() {
    const [state, send] = createModel({
        init: initialAccountModel,
        update: updateAccount,
        commands: createAccountCommands(),
    })
    const [nav] = usePageModel(routePage)

    return (
        <Query
            query={accountQueries.account}
            pending={
                <Card title="Account">
                    <Spinner label="Loading your account..." />
                </Card>
            }
            ok={(account) => (
                <AccountCard
                    account={account}
                    state={state()}
                    send={send}
                    paths={nav().paths}
                />
            )}
        />
    )
}
