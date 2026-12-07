/** @jsxImportSource @solidjs/web */

import type { Element as SolidElement } from 'solid-js'

import type { DroppedFile } from '../../logic/file-commands.ts'
import { acceptsFile, keepFile } from '../../runtime/browser-files.ts'

interface FilePartProps {
    readonly id: string
    readonly name: string
    readonly label: string
    /** File name suffixes (`.json`) or MIME types; empty or unset takes any file. */
    readonly accept?: readonly string[]
    /** Called with the picked or dropped file; read it with `readFile`. */
    readonly onFile: (file: DroppedFile) => void
    readonly testId?: string
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
}

/** Keeps the first file in `list` that `accept` takes and hands it on. */
function deliver(
    list: FileList | null | undefined,
    props: FilePartProps
): boolean {
    const accept = props.accept ?? []
    for (let i = 0; i < (list?.length ?? 0); i += 1) {
        const file = list?.item(i)
        if (file && acceptsFile({ accept, file })) {
            props.onFile(keepFile(file))
            return true
        }
    }
    return false
}

/**
 * A labelled `<input type="file">`. The browser keeps the picked `File`;
 * `onFile` gets a plain `DroppedFile` reference to pass to `readFile`.
 * Nothing is uploaded.
 */
export function FileInput(props: FilePartProps): SolidElement {
    return (
        <div class="ui-field">
            <label class="ui-field-label" for={props.id}>
                {props.label}
            </label>
            <input
                class="ui-file-input"
                type="file"
                id={props.id}
                name={props.name}
                accept={(props.accept ?? []).join(',') || undefined}
                data-testid={props.testId}
                data-focus-id={props.focusId}
                onChange={(e) => {
                    deliver(e.currentTarget.files, props)
                }}
            />
        </div>
    )
}

/**
 * A `FileInput` inside a zone a file can be dropped on. The file input is
 * always there (browser agents and keyboards use it); dropping is extra.
 * With JS off the zone says it needs JavaScript to read the file.
 */
export function DropZone(props: FilePartProps): SolidElement {
    return (
        <div
            class="ui-drop-zone"
            onDragOver={(e) => {
                if (Array.from(e.dataTransfer?.types ?? []).includes('Files'))
                    e.preventDefault()
            }}
            onDrop={(e) => {
                const list = e.dataTransfer?.files
                if (!list || list.length === 0) return
                // The zone takes the drop: no browser navigation, and no
                // page-wide `fileDrop` for the same file.
                e.preventDefault()
                e.stopPropagation()
                deliver(list, props)
            }}
        >
            <FileInput {...props} />
            <noscript>
                <p class="ui-field-hint">
                    This needs JavaScript to read your file.
                </p>
            </noscript>
        </div>
    )
}
