import type { CommandHandlers } from '@alecsibilia/ui-kit/logic'

import type {
    AccountCommand,
    AccountMsg,
    SignInCommand,
    SignInMsg,
} from '../models/account.model.ts'
import { accountMutations } from '../mutations/account.mutations.ts'

/** The mutation registry the handlers use (a fake one in tests). */
export interface AccountApi {
    readonly mutations: typeof accountMutations
}

const REAL: AccountApi = { mutations: accountMutations }

/** Sign-in: runs `signIn`; the result returns as `Finished` (decided in `update`). */
export function createSignInCommands(
    api: AccountApi = REAL
): CommandHandlers<SignInCommand, SignInMsg> {
    return {
        SubmitSignIn: (cmd, ctx) => {
            ctx.mutate({
                mutation: api.mutations.signIn,
                input: cmd.input,
                toMessage: (result) => ({
                    _tag: 'Finished',
                    result,
                }),
            })
        },
    }
}

/** Account page: rename, sign-out and the theme switch. */
export function createAccountCommands(
    api: AccountApi = REAL
): CommandHandlers<AccountCommand, AccountMsg> {
    return {
        SubmitRename: (cmd, ctx) => {
            ctx.mutate({
                mutation: api.mutations.updateDisplayName,
                input: cmd.input,
                toMessage: (result) => ({
                    _tag: 'RenameFinished',
                    result,
                }),
            })
        },
        SubmitSignOut: (cmd, ctx) => {
            ctx.mutate({
                mutation: api.mutations.signOut,
                input: undefined,
                toMessage: (result) => ({
                    _tag: 'SignOutFinished',
                    result,
                    next: cmd.next,
                }),
            })
        },
        SubmitLinkDevice: (cmd, ctx) => {
            ctx.mutate({
                mutation: api.mutations.linkDevice,
                input: cmd.input,
                toMessage: (result) => ({ _tag: 'LinkDeviceFinished', result }),
            })
        },
        SubmitTheme: (cmd, ctx) => {
            ctx.mutate({
                mutation: api.mutations.setTheme,
                input: cmd.input,
                toMessage: (result) => ({ _tag: 'ThemeFinished', result }),
            })
        },
    }
}
