import {
    applyTheme,
    formStatusOf,
    formSubmitting,
    formIdle,
    hrefFor,
    matchTag,
    navigate,
    type ApplyThemeCommand,
    type FormFields,
    type FormStatus,
    type NavigateCommand,
    type ResultValue,
    type ThemeChoice,
    type UnexpectedQueryError,
} from '@alecsibilia/ui-kit/logic'

import { formatClock } from './format.model.ts'
import {
    afterSignIn,
    to,
    type AppAuth,
    type AppPaths,
    type Route,
} from './shell.model.ts'

import { routeAuth } from '../routes.ts'
import type {
    Account,
    DeviceLinked,
    LinkDeviceError,
    LinkDeviceInput,
    SetThemeError,
    SetThemeInput,
    SignInError,
    SignInInput,
    SignInReceipt,
    SignOutError,
    SignOutReceipt,
    ThemeReceipt,
    UpdateDisplayNameError,
    UpdateDisplayNameInput,
    Viewer,
} from '../schemas/account.schema.ts'

/**
 * The account feature's forms (sign-in, rename, sign-out). Each form's
 * model holds only its `FormStatus` (pending, field errors from
 * `ValidationFailed`): the signed-in user is server data, read with
 * `<Query query={accountQueries.account}>`, and the nav reads
 * `accountQueries.viewer`. Each mutation `invalidates` both, so they
 * refetch after a submit. Without JS the same `<Form>`s post to the server
 * functions and the server redirects (see the kit's `<Form>`).
 */

// ---------------------------------------------------------------------------
// Sign-in page (`/sign-in?next=...`)
// ---------------------------------------------------------------------------

export interface SignInModel {
    readonly form: FormStatus
    /** Where to go once signed in (the page's `signInNext`; set on submit). */
    readonly next: string
}

export type SignInMsg =
    | {
          readonly _tag: 'Submitted'
          readonly fields: FormFields
          /** Where to go once signed in (`signInNext`, from the island's props). */
          readonly next: string
      }
    | {
          readonly _tag: 'Finished'
          readonly result: ResultValue<
              SignInReceipt,
              SignInError | UnexpectedQueryError
          >
      }

export type SignInCommand =
    | { readonly _tag: 'SubmitSignIn'; readonly input: SignInInput }
    | NavigateCommand

export const initialSignInModel: SignInModel = { form: formIdle, next: '' }

/** The `signIn` input from the form's fields (the server decodes and validates it). */
export function signInInputOf(fields: FormFields): SignInInput {
    return { display_name: fields.display_name ?? '' }
}

export function updateSignIn(
    model: SignInModel,
    msg: SignInMsg
): readonly [SignInModel, readonly SignInCommand[]] {
    return matchTag(msg, {
        Submitted: ({ fields, next }) => {
            if (model.form._tag === 'Submitting') return [model, []]
            return [
                { form: formSubmitting, next },
                [{ _tag: 'SubmitSignIn', input: signInInputOf(fields) }],
            ]
        },
        // Signed in: the session cookie came back on the mutation's response;
        // go on to `next` (`signInNext`: the same rule as the no-JS form's
        // redirect). `/account` is in this page's section ("account"), so that
        // is a client navigation; anything else (`/`, section "app") is a full
        // load. Either way the next page is a fresh server render, signed in.
        Finished: ({ result }) => {
            const form = formStatusOf(result)
            return result._tag === 'Ok' && model.next !== ''
                ? [{ ...model, form }, [navigate({ href: model.next })]]
                : [{ ...model, form }, []]
        },
    })
}

type SignInRoute = Extract<Route, { readonly _tag: 'SignIn' }>

/**
 * Where a no-JS sign-in goes on success (`_next`): `?next=` when it is a
 * page of this app, else `/account`. The same rule the kit's route model
 * applies after a JS sign-in (`afterSignIn`).
 */
export function signInNext(
    route: SignInRoute,
    paths: AppPaths,
    auth: AppAuth
): string {
    return hrefFor({
        table: paths,
        route: afterSignIn({ paths, auth, next: route.search.next }),
    })
}

/** `signInNext` with the app's auth routes (`routeAuth`): what the sign-in page reads. */
export function signInNextHref(route: SignInRoute, paths: AppPaths): string {
    return signInNext(route, paths, routeAuth)
}

// ---------------------------------------------------------------------------
// Account page (`/account`, `auth: "required"`)
// ---------------------------------------------------------------------------

export interface AccountModel {
    readonly rename: FormStatus
    readonly signOut: FormStatus
    /** The theme switch's form (`setTheme`). */
    readonly theme: FormStatus
    /** The theme the switch shows (a draft until saved). */
    readonly themeChoice: ThemeChoice
    /** The link-a-device form (`linkDevice`, a code in boxes). */
    readonly linkDevice: FormStatus
}

export type AccountMsg =
    | { readonly _tag: 'RenameSubmitted'; readonly fields: FormFields }
    | {
          readonly _tag: 'RenameFinished'
          readonly result: ResultValue<
              Account,
              UpdateDisplayNameError | UnexpectedQueryError
          >
      }
    | { readonly _tag: 'SignOutSubmitted'; readonly next: string }
    | {
          readonly _tag: 'SignOutFinished'
          readonly result: ResultValue<
              SignOutReceipt,
              SignOutError | UnexpectedQueryError
          >
          readonly next: string
      }
    | { readonly _tag: 'ThemeChosen'; readonly value: string }
    | { readonly _tag: 'ThemeSubmitted'; readonly fields: FormFields }
    | {
          readonly _tag: 'ThemeFinished'
          readonly result: ResultValue<
              ThemeReceipt,
              SetThemeError | UnexpectedQueryError
          >
      }
    | { readonly _tag: 'LinkDeviceSubmitted'; readonly fields: FormFields }
    | {
          readonly _tag: 'LinkDeviceFinished'
          readonly result: ResultValue<
              DeviceLinked,
              LinkDeviceError | UnexpectedQueryError
          >
      }

export type AccountCommand =
    | { readonly _tag: 'SubmitRename'; readonly input: UpdateDisplayNameInput }
    | { readonly _tag: 'SubmitSignOut'; readonly next: string }
    | { readonly _tag: 'SubmitTheme'; readonly input: SetThemeInput }
    | { readonly _tag: 'SubmitLinkDevice'; readonly input: LinkDeviceInput }
    | NavigateCommand
    | ApplyThemeCommand

export const initialAccountModel: AccountModel = {
    rename: formIdle,
    signOut: formIdle,
    theme: formIdle,
    themeChoice: 'auto',
    linkDevice: formIdle,
}

/** The theme switch's choices, in order. */
export const THEME_OPTIONS = [
    {
        value: 'light',
        label: 'Light',
        description: 'Dark text on a light page',
    },
    { value: 'dark', label: 'Dark', description: 'Light text on a dark page' },
    {
        value: 'auto',
        label: 'Auto (system)',
        description: 'Follows your device',
    },
] as const

/** A posted or chosen theme value as a `ThemeChoice` (anything else is `auto`). */
export function themeChoiceOf(value: string | undefined): ThemeChoice {
    return value === 'light' || value === 'dark' ? value : 'auto'
}

export function updateAccount(
    model: AccountModel,
    msg: AccountMsg
): readonly [AccountModel, readonly AccountCommand[]] {
    return matchTag(msg, {
        RenameSubmitted: ({ fields }) => {
            if (model.rename._tag === 'Submitting') return [model, []]
            return [
                { ...model, rename: formSubmitting },
                [
                    {
                        _tag: 'SubmitRename',
                        input: { display_name: fields.display_name ?? '' },
                    },
                ],
            ]
        },
        // The new name arrives through the account query's refetch (`invalidates`).
        RenameFinished: ({ result }) => [
            { ...model, rename: formStatusOf(result) },
            [],
        ],
        SignOutSubmitted: ({ next }) => {
            if (model.signOut._tag === 'Submitting') return [model, []]
            return [
                { ...model, signOut: formSubmitting },
                [{ _tag: 'SubmitSignOut', next }],
            ]
        },
        SignOutFinished: ({ result, next }) => [
            { ...model, signOut: formStatusOf(result) },
            result._tag === 'Ok' ? [navigate({ href: next })] : [],
        ],
        ThemeChosen: ({ value }) => [
            { ...model, themeChoice: themeChoiceOf(value) },
            [],
        ],
        ThemeSubmitted: ({ fields }) => {
            if (model.theme._tag === 'Submitting') return [model, []]
            const theme = themeChoiceOf(fields.theme)
            return [
                { ...model, theme: formSubmitting, themeChoice: theme },
                [{ _tag: 'SubmitTheme', input: { theme } }],
            ]
        },
        LinkDeviceSubmitted: ({ fields }) => {
            if (model.linkDevice._tag === 'Submitting') return [model, []]
            return [
                { ...model, linkDevice: formSubmitting },
                [
                    {
                        _tag: 'SubmitLinkDevice',
                        input: { code: fields.code ?? '' },
                    },
                ],
            ]
        },
        LinkDeviceFinished: ({ result }) => [
            { ...model, linkDevice: formStatusOf(result) },
            [],
        ],
        // The cookie came back on the response; the open page follows now.
        ThemeFinished: ({ result }) => [
            { ...model, theme: formStatusOf(result) },
            result._tag === 'Ok'
                ? [applyTheme({ theme: result.value.theme })]
                : [],
        ],
    })
}

/** Where sign-out goes: the live demo. */
export function signOutNext(paths: AppPaths): string {
    return hrefFor({ table: paths, route: to.liveDemo() })
}

/** The account's initial for its `Avatar` (the kit upper-cases it). */
export function accountInitial(account: Account): string {
    return account.display_name.slice(0, 1)
}

/** The `Avatar`'s accessible name. */
export function accountAvatarLabel(account: Account): string {
    return `${account.display_name}'s account`
}

export function memberSinceLabel(account: Account): string {
    return `Member since ${formatClock(account.created_at)}`
}

export function sessionEndsLabel(account: Account): string {
    return `Session ends ${formatClock(account.session_expires_at)}`
}

// ---------------------------------------------------------------------------
// Nav: who is looking (`accountQueries.viewer`)
// ---------------------------------------------------------------------------

export function viewerLabel(
    viewer: Extract<Viewer, { readonly _tag: 'SignedIn' }>
): string {
    return `Signed in as ${viewer.display_name}`
}
