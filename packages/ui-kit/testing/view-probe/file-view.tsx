/**
 * A view for the FileInput and DropZone tests: one labelled file input and
 * one drop zone, each sending a Message carrying the `DroppedFile`.
 */
import type { DroppedFile } from '../../src/logic/index.ts'
import { DropZone, FileInput } from '../../src/ui/index.ts'

export type FileViewMsg =
    | { readonly _tag: 'Picked'; readonly file: DroppedFile }
    | { readonly _tag: 'Dropped'; readonly file: DroppedFile }

export function FileView(props: {
    readonly state: Record<string, never>
    readonly send: (msg: FileViewMsg) => void
}) {
    return (
        <section>
            <FileInput
                id="picked"
                name="picked"
                label="Pick export"
                accept={['.json']}
                onFile={(file) => props.send({ _tag: 'Picked', file })}
            />
            <DropZone
                id="dropped"
                name="dropped"
                label="Drop export"
                accept={['.json']}
                onFile={(file) => props.send({ _tag: 'Dropped', file })}
            />
        </section>
    )
}
