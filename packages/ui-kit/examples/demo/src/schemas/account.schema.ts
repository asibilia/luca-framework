import type {
    PlainTaggedError,
    RateLimited,
    Unauthorized,
    ValidationFailed,
} from '@alecsibilia/ui-kit/server'
import { Schema } from 'effect'

/*
 * Wire shapes of the account feature: demo sign-in / sign-out, the signed-in
 * visitor, and a protected read + write for the demo account page.
 *
 * Auth model (round 4, owner decision): an opaque session cookie backed by
 * D1 (`sessions`, `users`; `migrations/0003-auth.sql`). The Worker (and the
 * dev middleware) puts the session on `locals.session`, resolved lazily: D1
 * is read only when a program reads the Effect `Session` service (or before
 * an `auth: "required"` page renders). Server functions fail with
 * `Unauthorized` when there is none. `signIn` is rate-limited per client
 * (`RateLimited`). Session reads are
 * never shared-cached (`Cache-Control: private, no-store`).
 *
 * The browser imports this file type-only. Times are epoch ms (UTC).
 */

/**
 * A display name: 2-32 characters, letters, digits, spaces and `. _ -`.
 * Surrounding whitespace is trimmed before the checks (form fields arrive
 * as typed).
 */
export const DisplayNameSchema = Schema.Trim.check(
    Schema.isBetweenLength(2, 32, { message: 'Use 2 to 32 characters.' }),
    Schema.isPattern(/^[\p{L}\p{N} ._-]+$/u, {
        message: 'Use letters, digits, spaces, dots, dashes or underscores.',
    })
)

/**
 * `signIn` input. Form field: `display_name`. Demo only: no password and no
 * identity provider; every sign-in creates a fresh demo user.
 */
export const SignInInputSchema = Schema.Struct({
    display_name: DisplayNameSchema,
})

/** `updateDisplayName` input (protected mutation). Form field: `display_name`. */
export const UpdateDisplayNameInputSchema = Schema.Struct({
    display_name: DisplayNameSchema,
})

/**
 * `setTheme` input: the visitor's theme (the kit's `ThemeChoice`). Form
 * field: `theme`. `auto` clears the choice, so the system setting decides.
 */
export const SetThemeInputSchema = Schema.Struct({
    theme: Schema.Literals(['light', 'dark', 'auto']),
})

/**
 * `linkDevice` input (demo): the code a device shows. Form field: `code`,
 * posted as typed; the program normalises it (drops dashes and spaces,
 * upper-cases it).
 */
export const LinkDeviceInputSchema = Schema.Struct({ code: Schema.String })

/** What `linkDevice` returns: the device the code named. */
export const DeviceLinkedSchema = Schema.Struct({ device: Schema.String })

/** What `setTheme` returns (the `ui_theme` cookie rides on the response). */
export const ThemeReceiptSchema = SetThemeInputSchema

/** What `signIn` returns (the session cookie rides on the response). */
export const SignInReceiptSchema = Schema.Struct({
    user_id: Schema.String,
    display_name: Schema.String,
    /** Epoch ms: when the session ends (server-side expiry). */
    expires_at: Schema.Number,
})

/** What `signOut` returns (the cookie is cleared on the response). */
export const SignOutReceiptSchema = Schema.Struct({
    /** Epoch ms. */
    signed_out_at: Schema.Number,
})

/** The signed-in user's account (`loadAccount`, protected). */
export const AccountSchema = Schema.Struct({
    user_id: Schema.String,
    display_name: Schema.String,
    /** Epoch ms: when the demo user was created (first sign-in). */
    created_at: Schema.Number,
    /** Epoch ms: when this session ends. */
    session_expires_at: Schema.Number,
})

/**
 * Who is looking (`loadViewer`, never fails with `Unauthorized`): for a
 * header badge ("Sign in" vs "Signed in as ..."). A tagged union, not a
 * nullable.
 */
export const ViewerSchema = Schema.Union([
    Schema.TaggedStruct('Anonymous', {}),
    Schema.TaggedStruct('SignedIn', { display_name: Schema.String }),
])

export type SignInInput = typeof SignInInputSchema.Type
export type UpdateDisplayNameInput = typeof UpdateDisplayNameInputSchema.Type
export type SetThemeInput = typeof SetThemeInputSchema.Type
export type ThemeReceipt = typeof ThemeReceiptSchema.Type
export type LinkDeviceInput = typeof LinkDeviceInputSchema.Type
export type DeviceLinked = typeof DeviceLinkedSchema.Type
export type SignInReceipt = typeof SignInReceiptSchema.Type
export type SignOutReceipt = typeof SignOutReceiptSchema.Type
export type Account = typeof AccountSchema.Type
export type Viewer = typeof ViewerSchema.Type

export type SignInError = PlainTaggedError<ValidationFailed | RateLimited>
export type SignOutError = PlainTaggedError<ValidationFailed>
export type SetThemeError = PlainTaggedError<ValidationFailed>
export type LinkDeviceError = PlainTaggedError<ValidationFailed>
export type AccountLoadError = PlainTaggedError<Unauthorized | ValidationFailed>
export type ViewerLoadError = PlainTaggedError<ValidationFailed>
export type UpdateDisplayNameError = PlainTaggedError<
    Unauthorized | ValidationFailed
>
