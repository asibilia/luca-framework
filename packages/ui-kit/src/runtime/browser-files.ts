import type {
    DroppedFile,
    FileNotFoundError,
    FileTooLargeError,
    FileTypeRefusedError,
    ReadFileError,
} from '../logic/file-commands.ts'
import { err, ok, type Result } from '../logic/result.ts'
import {
    fileTooLarge,
    fileTypeRefused,
    hasAcceptedSuffix,
} from '../logic/upload-file.ts'

/**
 * The browser side of the file Commands and `fileDrop`: the page's `File`
 * objects kept by `ref` (models hold only `DroppedFile`), the one shared
 * window drop listener, and the file picker. Only `uploadFile` sends a
 * kept file anywhere.
 */

const files = new Map<unknown, File>()
let nextRef = 0

/** Keeps `file` for later `readFile`s and returns its plain reference. */
export function keepFile(file: File): DroppedFile {
    nextRef += 1
    const ref = `file:${nextRef}`
    files.set(ref, file)
    return { ref, name: file.name, size: file.size }
}

/**
 * Whether `file` matches `accept`: a `.suffix` matches the name (any case),
 * `type/*` the MIME family, anything else the exact MIME type. An empty
 * list accepts every file.
 */
export function acceptsFile({
    accept,
    file,
}: {
    readonly accept: readonly string[]
    readonly file: { readonly name: string; readonly type?: string }
}): boolean {
    if (accept.length === 0) return true
    const name = file.name.toLowerCase()
    const type = (file.type ?? '').toLowerCase()
    return accept.some((entry) => {
        const wanted = entry.trim().toLowerCase()
        if (wanted.startsWith('.')) return name.endsWith(wanted)
        if (wanted.endsWith('/*')) return type.startsWith(wanted.slice(0, -1))
        return wanted !== '' && type === wanted
    })
}

/** Reads a kept file as text, within `maxBytes`. */
export async function readKeptFile({
    file,
    maxBytes,
}: {
    readonly file: DroppedFile
    readonly maxBytes: number
}): Promise<Result<string, ReadFileError>> {
    const kept = files.get(file.ref)
    if (!kept) return err({ _tag: 'FileNotFound' })
    const { name, size } = kept
    if (size > maxBytes) return err(fileTooLarge({ name, size, maxBytes }))
    try {
        return ok(await kept.text())
    } catch (error) {
        console.error(`[ReadFile] ${kept.name}:`, error)
        return err({ _tag: 'FileUnreadable' })
    }
}

/** Why the browser sends no upload. */
type UploadRefused =
    | FileNotFoundError
    | FileTooLargeError
    | FileTypeRefusedError

/**
 * The kept `File` for an `uploadFile`, once its name ends in one of
 * `accept` and it is within `maxBytes` (checked in that order).
 */
export function keptUpload({
    file,
    accept,
    maxBytes,
}: {
    readonly file: DroppedFile
    readonly accept: readonly string[]
    readonly maxBytes: number
}): Result<File, UploadRefused> {
    const kept = files.get(file.ref)
    if (!kept) return err({ _tag: 'FileNotFound' })
    const { name, size } = kept
    if (!hasAcceptedSuffix({ name, accept }))
        return err(fileTypeRefused({ name, accept }))
    if (size > maxBytes) return err(fileTooLarge({ name, size, maxBytes }))
    return ok(kept)
}

/**
 * Opens the browser's file picker now (inside the caller's click) and
 * calls `onPick` with the picked file. Cancelling calls nothing.
 */
export function pickFile({
    accept,
    onPick,
}: {
    readonly accept: readonly string[]
    readonly onPick: (file: DroppedFile) => void
}): void {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept.join(',')
    // iOS Safari fires `change` only for a file input that is in the page.
    input.hidden = true
    const done = () => {
        input.removeEventListener('change', changed)
        input.removeEventListener('cancel', done)
        input.remove()
    }
    const changed = () => {
        done()
        const file = input.files?.item(0)
        if (file) onPick(keepFile(file))
    }
    input.addEventListener('change', changed)
    input.addEventListener('cancel', done)
    document.body.append(input)
    input.click()
}

/**
 * Hears one dropped `file`; `share()` keeps it and returns its reference
 * (call it only for a file you deliver, so unwanted files aren't kept).
 */
type DropHandler = (file: File, share: () => DroppedFile) => void

const dropHandlers = new Set<DropHandler>()

/** Whether a drag carries files (not text or a link). */
export const hasFiles = (event: DragEvent): boolean =>
    Array.from(event.dataTransfer?.types ?? []).includes('Files')

/** Without this, the browser opens a file dragged over the page. */
const onDragOver = (event: DragEvent) => {
    if (hasFiles(event)) event.preventDefault()
}

const onDrop = (event: DragEvent) => {
    const list = event.dataTransfer?.files
    if (!list || list.length === 0) return
    event.preventDefault()
    for (let i = 0; i < list.length; i += 1) {
        const file = list.item(i)
        if (!file) continue
        let dropped: DroppedFile | undefined
        const share = () => (dropped ??= keepFile(file))
        for (const handler of [...dropHandlers]) handler(file, share)
    }
}

/**
 * Listens for files dropped on the page. The first listener adds the
 * page's one window `dragover` and `drop` listener; the last one to stop
 * removes them.
 *
 * @returns Stops this listener.
 */
export function listenForDrops(handler: DropHandler): () => void {
    if (dropHandlers.size === 0) {
        window.addEventListener('dragover', onDragOver)
        window.addEventListener('drop', onDrop)
    }
    dropHandlers.add(handler)
    let stopped = false
    return () => {
        if (stopped) return
        stopped = true
        dropHandlers.delete(handler)
        if (dropHandlers.size > 0) return
        window.removeEventListener('dragover', onDragOver)
        window.removeEventListener('drop', onDrop)
    }
}
