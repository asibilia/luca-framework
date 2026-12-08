import type { KitCommand } from './kit-commands.ts'
import type { MutationDef } from './mutation-def.ts'
import type { UnexpectedQueryError } from './query-types.ts'
import type { Result as ResultValue, Tagged } from './result.ts'

/**
 * The types an app's Command handlers (`commands/*.commands.ts`) and
 * models are written against. The runtime that runs them is
 * `createModel` (`@alecsibilia/ui-kit/view`); these are plain types, so
 * the `commands/` layer imports only `@alecsibilia/ui-kit/logic`.
 */

export interface TraceEntry<Msg, Cmd> {
    readonly message: Msg
    readonly commands: readonly Cmd[]
    readonly at: number
}

/**
 * What an app Command handler may do. Deliberately small: handlers run
 * registered mutations and schedule Messages, nothing else. Reads are
 * `<Query>` (+ the `Refetch` kit Command); browser effects the app needs
 * (`StorageRead`, `StorageWrite`, `ScrollToTop`) are kit Commands returned
 * from `update`. There is no general "run this promise" escape hatch, so a
 * read or a write cannot bypass the query and mutation registries.
 */
export interface CommandContext<Msg> {
    /** Sends a Message to this model (dropped after the model is disposed). */
    readonly send: (msg: Msg) => void
    /**
     * Runs a registered mutation (`createMutationRegistry`) and sends
     * `toMessage(result)`. A thrown / network failure arrives as
     * `{ _tag: "Err", error: { _tag: "Unexpected", message } }`. After `Ok`,
     * the kit refetches every query in the mutation's `invalidates` in this
     * page's `<AppScope>`, even if this model was disposed while the write
     * was in flight (the write happened; other panels must not stay stale).
     * Only the result Message is dropped after disposal. Keep `toMessage`
     * a plain wrapper (`(result) => ({ _tag: "Saved", result })`): the
     * decision belongs in `update`.
     */
    readonly mutate: <Input, T, E extends Tagged>(args: {
        readonly mutation: MutationDef<Input, T, E>
        readonly input: Input
        readonly toMessage: (
            result: ResultValue<T, E | UnexpectedQueryError>
        ) => Msg
    }) => void
    /** Calls `fn` after `ms` unless the same key is scheduled again or cancelled. */
    readonly debounce: (args: {
        readonly key: string
        readonly ms: number
        readonly fn: () => void
    }) => void
    readonly cancel: (key: string) => void
}

/**
 * One handler per app Command tag. Kit Commands (`Refetch`, `StorageRead`,
 * `StorageWrite`, `ScrollToTop`, `WriteClipboard`, `Focus`, ...) are run by
 * the kit and need no handler.
 */
export type CommandHandlers<Cmd extends Tagged, Msg> = {
    readonly [K in Exclude<Cmd, KitCommand>['_tag']]: (
        cmd: Extract<Cmd, { readonly _tag: K }>,
        ctx: CommandContext<Msg>
    ) => void
}

/** What `init` returns: the model, or the model and its first Commands. */
export type InitResult<Model, Cmd> = Model | readonly [Model, readonly Cmd[]]
