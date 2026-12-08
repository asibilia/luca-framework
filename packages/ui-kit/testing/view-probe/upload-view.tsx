/**
 * A view for the `uploadFile` view probe: a `DropZone` whose dropped file a
 * real model sends with `uploadFile` to a fake mutation. The fake server
 * function records what it was called with (`uploadCalls`), and the
 * model's `toMessage` records the result it got (`uploadResults`), so the
 * probe can print both.
 */
import { Show } from 'solid-js'

import * as logic from '../../src/logic/index.ts'
import type { DroppedFile, KitCommand } from '../../src/logic/index.ts'
import { DropZone, Spinner } from '../../src/ui/index.ts'
import { createModel } from '../../src/view/model.ts'

export const uploadCalls: Array<{
    readonly isFile: boolean
    readonly name: string | null
    readonly size: number | null
}> = []

export const uploadResults: unknown[] = []

async function receiveSave(file: File) {
    uploadCalls.push({
        isFile: file instanceof File,
        name: file instanceof File ? file.name : null,
        size: file instanceof File ? file.size : null,
    })
    return logic.ok({ name: file.name, size: file.size })
}

const saves = logic.createMutationRegistry({
    id: 'saves',
    mutations: { upload: { run: receiveSave, invalidates: [] } },
})

interface UploadModel {
    readonly uploading: boolean
}

type UploadMsg =
    | { readonly _tag: 'Dropped'; readonly file: DroppedFile }
    | { readonly _tag: 'Uploaded'; readonly result: unknown }

function update(
    model: UploadModel,
    msg: UploadMsg
): readonly [UploadModel, readonly KitCommand[]] {
    if (msg._tag === 'Uploaded') return [{ uploading: false }, []]
    return [
        { uploading: true },
        [
            logic.uploadFile({
                file: msg.file,
                mutation: saves.upload,
                accept: ['.dsv', '.sav'],
                maxBytes: 1_048_576,
                toMessage: (result: unknown): UploadMsg => {
                    uploadResults.push(result)
                    return { _tag: 'Uploaded', result }
                },
            }),
        ],
    ]
}

export function UploadView(_props: {
    readonly state: Record<string, never>
    readonly send: (msg: never) => void
}) {
    const [model, send] = createModel({
        init: { uploading: false },
        update,
    })
    return (
        <section>
            <DropZone
                id="save"
                name="save"
                label="Drop a save"
                accept={['.dsv', '.sav']}
                onFile={(file) => send({ _tag: 'Dropped', file })}
            />
            <Show when={model().uploading}>
                <Spinner label="Uploading" />
            </Show>
        </section>
    )
}
