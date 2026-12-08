import type { RunTaskCommand } from './browser-tasks.ts'
import type { OpenFilePickerCommand, ReadFileCommand } from './file-commands.ts'
import type {
    AnyQueryRegistry,
    RegistryIdOf,
    RegistryInputOf,
} from './query-def.ts'
import { inputKeyOf, queryIdOf } from './query-key.ts'
import type { Result } from './result.ts'
import type { ApplyThemeCommand } from './theme.ts'
import type { UploadFileCommand } from './upload-file.ts'

/**
 * Commands the kit runs itself (no app handler). Import-free, so a
 * `.model.ts` returns them from `update` like any other Command.
 */

/**
 * Refetch a registry query in the page's `<AppScope>`: every `<Query>` of it
 * (every input, or only `inputKey`) moves to one fresh execution and keeps
 * showing its current value in place (`meta.isPending()` is true meanwhile).
 * Retry after an error is the same Command. Replaces hand-made
 * `revision` / `requestSeq` counter fields.
 */
export interface RefetchCommand {
    readonly _tag: 'Refetch'
    readonly queryId: string
    /** Only this input (`inputKeyOf`); absent = every input. */
    readonly inputKey?: string
}

/**
 * Reads browser storage (`localStorage`) and sends `toMessage(values)` with
 * the keys that hold a value (missing keys are absent). Runs only in the
 * browser; blocked storage (private mode, quota) reads as empty.
 */
export interface StorageReadCommand<Msg> {
    readonly _tag: 'StorageRead'
    readonly keys: readonly string[]
    /** Also read every stored key starting with one of these. */
    readonly prefixes?: readonly string[]
    readonly toMessage: (values: Readonly<Record<string, string>>) => Msg
}

/** Writes one browser storage key; `value: null` removes it. Browser only. */
export interface StorageWriteCommand {
    readonly _tag: 'StorageWrite'
    readonly key: string
    readonly value: string | null
}

/** Scrolls the window to the top (instant). Browser only. */
export interface ScrollToTopCommand {
    readonly _tag: 'ScrollToTop'
}

/** The browser refused a clipboard write (no permission, no clipboard). */
export interface ClipboardRefused {
    readonly _tag: 'ClipboardRefused'
    readonly message: string
}

/**
 * Writes `text` to the clipboard and sends `toMessage(result)`: `Ok` once
 * written, `Err(ClipboardRefused)` when the browser refuses. First-load
 * (no `import()` wait), so it runs inside the user's click. Browser only.
 */
export interface WriteClipboardCommand<Msg> {
    readonly _tag: 'WriteClipboard'
    readonly text: string
    readonly toMessage: (result: Result<void, ClipboardRefused>) => Msg
}

/**
 * Moves focus to the kit part rendered with `focusId={id}`
 * (`data-focus-id`). No matching part: nothing moves and a warning naming
 * the id is logged. Browser only.
 */
export interface FocusCommand {
    readonly _tag: 'Focus'
    readonly id: string
}

/**
 * Goes to `href` (built with `hrefFor` from the route table): a history
 * entry (or a replace), scroll to top, and every `urlChanged` model (the
 * route model) hears `UrlChanged`. Browser only. Elm's `Nav.pushUrl`.
 */
export interface NavigateCommand {
    readonly _tag: 'Navigate'
    readonly href: string
    readonly replace?: boolean
}

/**
 * Every Command the kit's runner handles itself. App Commands (with
 * handlers) only run registered mutations and timers; any other effect the
 * app needs is one of these, so reads and writes cannot bypass the query
 * and mutation registries.
 */
export type KitCommand =
    | RefetchCommand
    | StorageReadCommand<any>
    | StorageWriteCommand
    | ScrollToTopCommand
    | NavigateCommand
    | WriteClipboardCommand<any>
    | FocusCommand
    | ReadFileCommand<any>
    | OpenFilePickerCommand<any>
    | UploadFileCommand<any>
    | RunTaskCommand<any>
    | ApplyThemeCommand

/** Tags of `KitCommand`s (the runner checks these before app handlers). */
export const KIT_COMMAND_TAGS: ReadonlySet<string> = new Set([
    'Refetch',
    'StorageRead',
    'StorageWrite',
    'ScrollToTop',
    'Navigate',
    'WriteClipboard',
    'Focus',
    'ReadFile',
    'OpenFilePicker',
    'UploadFile',
    'RunTask',
    'ApplyTheme',
])

/**
 * `StorageRead` Command: read `keys`, then send `toMessage(values)`.
 *
 * @example
 * ```ts
 * const draftsLoaded = (values: Readonly<Record<string, string>>): Msg => ({ _tag: "DraftsLoaded", values });
 * init: () => [initialModel, [readStorage({ keys: ["app:notes"], toMessage: draftsLoaded })]],
 * ```
 */
export function readStorage<Msg>({
    keys,
    toMessage,
    prefixes,
}: {
    readonly keys: readonly string[]
    readonly toMessage: (values: Readonly<Record<string, string>>) => Msg
    readonly prefixes?: readonly string[]
}): StorageReadCommand<Msg> {
    return prefixes && prefixes.length > 0
        ? { _tag: 'StorageRead', keys, prefixes, toMessage }
        : { _tag: 'StorageRead', keys, toMessage }
}

/** `StorageWrite` Command; `null` removes the key. */
export function writeStorage({
    key,
    value,
}: {
    readonly key: string
    readonly value: string | null
}): StorageWriteCommand {
    return { _tag: 'StorageWrite', key, value }
}

/**
 * `Navigate` Command.
 *
 * @example
 * ```ts
 * // in update, after a sign-in succeeded:
 * Ok: () => [model, [navigate({ href: hrefFor({ table: paths, route: { _tag: "Account", params: {}, search: {} } }) })]]
 * ```
 */
export function navigate({
    href,
    replace,
}: {
    readonly href: string
    readonly replace?: boolean
}): NavigateCommand {
    return replace
        ? { _tag: 'Navigate', href, replace: true }
        : { _tag: 'Navigate', href }
}

/** `ScrollToTop` Command. */
export function scrollToTop(): ScrollToTopCommand {
    return { _tag: 'ScrollToTop' }
}

/**
 * `WriteClipboard` Command.
 *
 * @example
 * ```ts
 * const copied = (result: Result<void, ClipboardRefused>): Msg => ({ _tag: "LinkCopied", result });
 * CopyClicked: () => [model, [writeClipboard({ text: model.link, toMessage: copied })]],
 * ```
 */
export function writeClipboard<Msg>({
    text,
    toMessage,
}: {
    readonly text: string
    readonly toMessage: (result: Result<void, ClipboardRefused>) => Msg
}): WriteClipboardCommand<Msg> {
    return { _tag: 'WriteClipboard', text, toMessage }
}

/**
 * `Focus` Command: focus the kit part with `focusId={id}`.
 *
 * @example
 * ```ts
 * // in update, after a failed submit:
 * Failed: () => [model, [focus({ id: "email-field" })]],
 * ```
 */
export function focus({ id }: { readonly id: string }): FocusCommand {
    return { _tag: 'Focus', id }
}

/**
 * Builds `Refetch` Commands for one registry. Curried like `listen`: the
 * registry type is explicit (`import type`), the id string and query name
 * are checked against it.
 *
 * @param registry - The registry id given to `createQueryRegistry({ id, queries })`.
 * @returns `({ name, input? }) => RefetchCommand`; without an `input` key,
 *   every input of the query refetches.
 *
 * @example
 * ```ts
 * import type { plannerQueries } from "../../server/planner.queries.ts";
 * const plannerRefetch = refetch<typeof plannerQueries>("planner");
 *
 * // in update:
 * RetryRequested: () => [model, [plannerRefetch({ name: "simStats" })]],
 * ```
 */
export function refetch<R extends AnyQueryRegistry>(
    registry: RegistryIdOf<R>
): <K extends keyof R & string>(
    args:
        | { readonly name: K }
        | { readonly name: K; readonly input: RegistryInputOf<R, K> }
) => RefetchCommand {
    return (args) => {
        const queryId = queryIdOf({ registry, name: args.name })
        return 'input' in args
            ? { _tag: 'Refetch', queryId, inputKey: inputKeyOf(args.input) }
            : { _tag: 'Refetch', queryId }
    }
}
