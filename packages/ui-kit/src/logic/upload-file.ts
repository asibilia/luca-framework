import type {
    DroppedFile,
    FileNotFoundError,
    FileTooLargeError,
    FileTypeRefusedError,
} from './file-commands.ts'
import type { MutationDef } from './mutation-def.ts'
import type { UnexpectedQueryError } from './query-types.ts'
import type { Result, Tagged } from './result.ts'

/**
 * Uploading one picked or dropped file to a server function: the
 * `uploadFile` Command (the browser checks the file, then calls the
 * mutation's server function with the `File`), and the argument and error
 * rules it shares with `/server`'s `decodeUpload`.
 */

/** The kit's ceiling on one uploaded file: 10 MiB. */
export const UPLOAD_MAX_BYTES = 10_485_760

/**
 * The largest server-function request body the kit lets through (the
 * Worker's 413 gate and Solid's `bodySizeLimit`): the upload ceiling plus
 * 65,536 bytes for the form-data framing. Only a one-file upload gets this
 * far; the Worker keeps every other call to 1 MiB.
 */
export const SERVER_BODY_CEILING = UPLOAD_MAX_BYTES + 65_536

/** What the browser's checks and the transport add to a server function's own errors. */
export type UploadFileError =
    | FileTooLargeError
    | FileTypeRefusedError
    | FileNotFoundError
    | UnexpectedQueryError

/** A server function that takes one uploaded `File`. */
export type UploadServerFunction = (
    file: File
) => Promise<Result<unknown, Tagged>> | Result<unknown, Tagged>

/**
 * What `uploadFile`'s `toMessage` receives for a mutation whose server
 * function is `Fn`: its own `Ok`, or its own errors, the browser's
 * `FileTooLarge` / `FileTypeRefused`, `FileNotFound` or `Unexpected`.
 */
export type UploadFileResult<Fn extends UploadServerFunction> =
    Awaited<ReturnType<Fn>> extends Result<infer T, infer E>
        ? Result<T, E | UploadFileError>
        : never

/** Sends one kept file to a mutation's server function (browser only). */
export interface UploadFileCommand<Msg> {
    readonly _tag: 'UploadFile'
    readonly file: DroppedFile
    readonly mutation: MutationDef<File, unknown, Tagged>
    readonly accept: readonly string[]
    readonly maxBytes: number
    readonly toMessage: (result: Result<unknown, Tagged>) => Msg
}

/**
 * Throws a programming error, prefixed `who:`, unless `maxBytes` is a
 * whole number from 1 to `UPLOAD_MAX_BYTES` and `accept` lists at least
 * one file name suffix (each starting with `.`).
 */
export function checkUploadArgs({
    who,
    accept,
    maxBytes,
}: {
    readonly who: string
    readonly accept: readonly string[]
    readonly maxBytes: number
}): void {
    if (Number.isInteger(maxBytes) && maxBytes > UPLOAD_MAX_BYTES) {
        throw new Error(
            `${who}: maxBytes ${maxBytes} is above the kit's ${UPLOAD_MAX_BYTES}-byte ceiling.`
        )
    }
    if (!Number.isInteger(maxBytes) || maxBytes < 1) {
        throw new Error(
            `${who}: maxBytes must be a whole number from 1 to ${UPLOAD_MAX_BYTES}; got ${maxBytes}.`
        )
    }
    if (accept.length === 0) {
        throw new Error(
            `${who}: accept must list at least one file name suffix.`
        )
    }
    for (const entry of accept) {
        if (!entry.startsWith('.')) {
            throw new Error(
                `${who}: accept entry "${entry}" is not a file name suffix (start it with ".").`
            )
        }
    }
}

/** Whether `name` ends in one of the `accept` suffixes, in any case. */
export function hasAcceptedSuffix({
    name,
    accept,
}: {
    readonly name: string
    readonly accept: readonly string[]
}): boolean {
    const lower = name.toLowerCase()
    return accept.some((suffix) => lower.endsWith(suffix.toLowerCase()))
}

/** The shared `FileTooLarge` for a `size`-byte `name` over `maxBytes`. */
export function fileTooLarge({
    name,
    size,
    maxBytes,
}: {
    readonly name: string
    readonly size: number
    readonly maxBytes: number
}): FileTooLargeError {
    return {
        _tag: 'FileTooLarge',
        name,
        size,
        max_bytes: maxBytes,
        message: `file "${name}" is ${size} bytes; the limit is ${maxBytes}.`,
    }
}

/** The shared `FileTypeRefused` for `name`, listing `accept` as given. */
export function fileTypeRefused({
    name,
    accept,
}: {
    readonly name: string
    readonly accept: readonly string[]
}): FileTypeRefusedError {
    return {
        _tag: 'FileTypeRefused',
        name,
        accept,
        message: `file "${name}" is not one of: ${accept.join(', ')}.`,
    }
}

/**
 * `UploadFile` Command: checks the kept `file` against `accept` (file name
 * suffixes, any case) and `maxBytes` (required, 1 to 10,485,760), then
 * calls `mutation`'s server function with the `File` as its one argument
 * and sends `toMessage(result)`. A refused or missing file sends nothing to
 * the server. `invalidates` and `changesAccess` apply as in `ctx.mutate`.
 * The model's own state until the result Message is the pending state;
 * there is no byte-level progress. Throws at the call for bad arguments.
 *
 * @example
 * ```ts
 * SaveDropped: ({ file }) => [{ ...model, uploading: true }, [uploadFile({ file, mutation: savesMutations.upload, accept: ['.dsv', '.sav'], maxBytes: 1_048_576, toMessage: (result) => ({ _tag: 'SaveUploaded', result }) })]]
 * ```
 */
export function uploadFile<Msg, T, E extends Tagged>({
    file,
    mutation,
    accept,
    maxBytes,
    toMessage,
}: {
    readonly file: DroppedFile
    readonly mutation: MutationDef<File, T, E>
    readonly accept: readonly string[]
    readonly maxBytes: number
    readonly toMessage: (result: Result<T, E | UploadFileError>) => Msg
}): UploadFileCommand<Msg> {
    checkUploadArgs({ who: 'uploadFile', accept, maxBytes })
    return {
        _tag: 'UploadFile',
        file,
        mutation,
        accept,
        maxBytes,
        // The runner hands back what this mutation and the checks give.
        toMessage: toMessage as UploadFileCommand<Msg>['toMessage'],
    }
}
