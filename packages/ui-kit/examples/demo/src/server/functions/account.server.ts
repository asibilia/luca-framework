import type { ResultValue } from '@alecsibilia/ui-kit/logic'
import { GET, PRIVATE_READ } from '@alecsibilia/ui-kit/server'

import type {
    Account,
    AccountLoadError,
    DeviceLinked,
    LinkDeviceError,
    LinkDeviceInput,
    SetThemeError,
    SetThemeInput,
    ThemeReceipt,
    SignInError,
    SignInInput,
    SignInReceipt,
    SignOutError,
    SignOutReceipt,
    UpdateDisplayNameError,
    UpdateDisplayNameInput,
    Viewer,
    ViewerLoadError,
} from '../../schemas/account.schema.ts'
import { runApp, runRead } from '../layer.ts'
import { linkDeviceProgram } from '../programs/account-device.programs.ts'
import { setThemeProgram } from '../programs/account-theme.programs.ts'
import {
    getAccountProgram,
    getViewerProgram,
    signInProgram,
    signOutProgram,
    updateDisplayNameProgram,
} from '../programs/account.programs.ts'

/*
 * The account feature's server functions (demo auth). Every one is a public
 * HTTP endpoint: each decodes its raw argument first (`ValidationFailed`
 * with `field_errors`), and the writes double as no-JS form actions (`fn.url`
 * as `<form action>`; the kit's `formActionHandler` answers with a 303 and a
 * flash). Session reads are never shared-cached (`runRead` forces
 * `private, no-store`).
 *
 * Nothing else lives at module level here: after the compiler swaps each
 * body for a client reference, this module is in the client bundle.
 */

// --- Reads (GET, private) ----------------------------------------------------

/** Who is looking: `Anonymous` or `SignedIn { display_name }`. Never `Unauthorized`. */
export const loadViewer = GET(
    async (): Promise<ResultValue<Viewer, ViewerLoadError>> => {
        'use server'
        return runRead({
            policy: PRIVATE_READ,
            program: getViewerProgram(undefined),
        })
    }
)

/** The signed-in user's account; `Unauthorized` without a session. */
export const loadAccount = GET(
    async (): Promise<ResultValue<Account, AccountLoadError>> => {
        'use server'
        return runRead({
            policy: PRIVATE_READ,
            program: getAccountProgram(undefined),
        })
    }
)

// --- Writes (POST; also no-JS form actions) ---------------------------------

/**
 * Demo sign-in: creates a user named `displayName` and a session, and sets
 * the session cookie on the response. Form field: `display_name`.
 */
export async function signIn(
    input: SignInInput
): Promise<ResultValue<SignInReceipt, SignInError>> {
    'use server'
    return runApp(signInProgram(input))
}

/** Ends this browser's session (if any) and clears the cookie. No fields. */
export async function signOut(): Promise<
    ResultValue<SignOutReceipt, SignOutError>
> {
    'use server'
    return runApp(signOutProgram(undefined))
}

/** Renames the signed-in user; `Unauthorized` without a session. Form field: `display_name`. */
export async function updateDisplayName(
    input: UpdateDisplayNameInput
): Promise<ResultValue<Account, UpdateDisplayNameError>> {
    'use server'
    return runApp(updateDisplayNameProgram(input))
}

/** Saves the visitor's theme in the `ui_theme` cookie (`auto` clears it). Form field: `theme`. */
export async function setTheme(
    input: SetThemeInput
): Promise<ResultValue<ThemeReceipt, SetThemeError>> {
    'use server'
    return runApp(setThemeProgram(input))
}

/** Links a device by the code it shows (demo). Form field: `code`, posted as typed. */
export async function linkDevice(
    input: LinkDeviceInput
): Promise<ResultValue<DeviceLinked, LinkDeviceError>> {
    'use server'
    return runApp(linkDeviceProgram(input))
}
