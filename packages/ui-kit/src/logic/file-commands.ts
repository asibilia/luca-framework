/**
 * File Commands and the page-wide file drop, as plain data. Import-free
 * (types only), so a `.model.ts` returns them like any other Command or
 * subscription. The kit keeps the real `File` in the browser; a model only
 * ever holds a `DroppedFile` reference. Nothing is uploaded unless the app
 * sends one with `uploadFile` (`upload-file.ts`).
 */

import type { Result } from './result.ts'
import type { SubscriptionKeySource } from './subscriptions.ts'

/**
 * A file the player dropped or picked, as plain data. `ref` names the
 * browser `File` the kit keeps; pass the whole value to `readFile`.
 */
export interface DroppedFile {
    /** Opaque, JSON-safe handle to the kept `File`; never inspect it. */
    readonly ref: unknown
    readonly name: string
    readonly size: number
}

/**
 * The file is larger than `maxBytes` (`readFile`, `uploadFile`,
 * `decodeUpload`). `message`: `file "big.dsv" is 2097152 bytes; the limit
 * is 1048576.` Wire keys, so `snake_case`.
 */
export interface FileTooLargeError {
    readonly _tag: 'FileTooLarge'
    readonly name: string
    readonly size: number
    readonly max_bytes: number
    readonly message: string
}

/**
 * The file's name ends in none of `accept` (`uploadFile`, `decodeUpload`).
 * `message`: `file "notes.txt" is not one of: .dsv, .sav.`
 */
export interface FileTypeRefusedError {
    readonly _tag: 'FileTypeRefused'
    readonly name: string
    readonly accept: readonly string[]
    readonly message: string
}

/** The kit no longer holds the file (the page was reloaded since). */
export interface FileNotFoundError {
    readonly _tag: 'FileNotFound'
}

/** The browser failed to read the file. */
export interface FileUnreadableError {
    readonly _tag: 'FileUnreadable'
}

export type ReadFileError =
    | FileTooLargeError
    | FileNotFoundError
    | FileUnreadableError

/** Reads a dropped or picked file as text, in the browser. */
export interface ReadFileCommand<Msg> {
    readonly _tag: 'ReadFile'
    readonly file: DroppedFile
    readonly as: 'text'
    readonly maxBytes: number
    readonly toMessage: (result: Result<string, ReadFileError>) => Msg
}

/** Opens the browser's file picker inside the current click. */
export interface OpenFilePickerCommand<Msg> {
    readonly _tag: 'OpenFilePicker'
    readonly accept: readonly string[]
    readonly toMessage: (file: DroppedFile) => Msg
}

/** A file dropped anywhere on the page (one shared window listener). */
export interface FileDropSubscription<Msg> {
    readonly _tag: 'FileDrop'
    readonly key: string
    readonly keySource: SubscriptionKeySource
    readonly accept: readonly string[]
    readonly toMessage: (file: DroppedFile) => Msg
}

/**
 * `ReadFile` Command: reads `file` as text and sends `toMessage(result)`:
 * `Ok` with the text, or `Err` `FileTooLarge` when the file is larger than
 * `maxBytes` (nothing is read then).
 *
 * @example
 * ```ts
 * FileDropped: ({ file }) => [model, [readFile({ file, as: "text", maxBytes: 5_000_000, toMessage: (result) => ({ _tag: "FileRead", result }) })]]
 * ```
 */
export function readFile<Msg>({
    file,
    as,
    maxBytes,
    toMessage,
}: {
    readonly file: DroppedFile
    readonly as: 'text'
    readonly maxBytes: number
    readonly toMessage: (result: Result<string, ReadFileError>) => Msg
}): ReadFileCommand<Msg> {
    return { _tag: 'ReadFile', file, as, maxBytes, toMessage }
}

/**
 * `OpenFilePicker` Command: opens the file picker at once (a first-load
 * Command, so it runs inside the user's click) and sends
 * `toMessage(file)` when one is picked. Cancelling sends nothing.
 *
 * @param args.accept - File name suffixes (`.json`) or MIME types.
 */
export function openFilePicker<Msg>({
    accept,
    toMessage,
}: {
    readonly accept: readonly string[]
    readonly toMessage: (file: DroppedFile) => Msg
}): OpenFilePickerCommand<Msg> {
    return { _tag: 'OpenFilePicker', accept, toMessage }
}

/**
 * Sends `toMessage(file)` for each file dropped anywhere on the page that
 * matches `accept`. However many models subscribe, the page keeps one
 * window listener. A file dropped before the page is ready opens in the
 * browser.
 *
 * @param args.accept - File name suffixes (`.json`) or MIME types.
 *
 * @example
 * ```ts
 * subscriptions: () => [fileDrop({ accept: [".json"], toMessage: (file) => ({ _tag: "FileDropped", file }) })]
 * ```
 */
export function fileDrop<Msg>({
    accept,
    toMessage,
}: {
    readonly accept: readonly string[]
    readonly toMessage: (file: DroppedFile) => Msg
}): FileDropSubscription<Msg> {
    return {
        _tag: 'FileDrop',
        key: `file-drop:${accept.join(',')}`,
        keySource: 'derived',
        accept,
        toMessage,
    }
}
