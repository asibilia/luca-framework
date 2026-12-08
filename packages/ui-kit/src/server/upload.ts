import { Effect } from 'effect'

import { FileTooLarge, FileTypeRefused, ValidationFailed } from './errors.ts'

import {
    checkUploadArgs,
    fileTooLarge,
    fileTypeRefused,
    hasAcceptedSuffix,
} from '../logic/upload-file.ts'

/** One uploaded file, its bytes read once its name and size passed. */
export interface UploadedFile {
    readonly name: string
    readonly size: number
    readonly bytes: Uint8Array
}

const EXPECTED_ONE_FILE = 'upload: expected one file.'

/**
 * Decodes an upload server function's raw argument (what `uploadFile`
 * sends: one `File`). It checks the name against `accept` (file name
 * suffixes, any case), then `size` against `maxBytes`, before reading a
 * byte, so a hand-made request can't skip the browser's checks. Fails with
 * `FileTypeRefused`, `FileTooLarge`, or `ValidationFailed` for anything
 * but a `File`. Throws at the call for bad arguments (`maxBytes` must be a
 * whole number from 1 to 10,485,760).
 *
 * @example
 * ```ts
 * const receiveSave = decodeUpload({ accept: ['.dsv', '.sav'], maxBytes: 1_048_576 })
 * export async function uploadSave(raw: File) {
 *     'use server'
 *     return runApp(Effect.flatMap(receiveSave(raw), storeSaveProgram))
 * }
 * ```
 */
export function decodeUpload({
    accept,
    maxBytes,
}: {
    readonly accept: readonly string[]
    readonly maxBytes: number
}): (
    raw: unknown
) => Effect.Effect<
    UploadedFile,
    FileTooLarge | FileTypeRefused | ValidationFailed
> {
    checkUploadArgs({ who: 'decodeUpload', accept, maxBytes })
    return (raw) => {
        if (!(raw instanceof File)) {
            return Effect.fail(
                new ValidationFailed({
                    message: EXPECTED_ONE_FILE,
                    field_errors: [{ field: '', message: EXPECTED_ONE_FILE }],
                })
            )
        }
        const { name, size } = raw
        if (!hasAcceptedSuffix({ name, accept })) {
            const { message } = fileTypeRefused({ name, accept })
            return Effect.fail(new FileTypeRefused({ name, accept, message }))
        }
        if (size > maxBytes) {
            const { max_bytes, message } = fileTooLarge({
                name,
                size,
                maxBytes,
            })
            return Effect.fail(
                new FileTooLarge({ name, size, max_bytes, message })
            )
        }
        return Effect.map(
            Effect.promise(() => raw.arrayBuffer()),
            (buffer): UploadedFile => ({
                name,
                size,
                bytes: new Uint8Array(buffer),
            })
        )
    }
}
