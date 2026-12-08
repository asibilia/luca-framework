/**
 * The `uploadFile` and `readFile` browser checks, on the browser build of
 * Solid (`bun --conditions=browser <this file>`);
 * `src/view/upload-file.test.ts` asserts on the JSON it prints.
 *
 * Files are kept the way the kit's file parts keep them (`keepFile`), then
 * the kit's real Command runner runs the Commands against a fake mutation
 * whose server function records every argument it is called with:
 * 1. a 2,097,152-byte `big.dsv` over `maxBytes: 1048576` is refused;
 * 2. `notes.txt` is refused by `accept: ['.dsv', '.sav']`, `GAME.DSV` is sent;
 * 3. a `DroppedFile` whose kept `File` is gone gives `FileNotFound`;
 * 4. `readFile` on a 2,097,152-byte `big.json` gives the shared `FileTooLarge`.
 */
import * as logic from '../src/logic/index.ts'
import type { DroppedFile, KitCommand } from '../src/logic/index.ts'
import { keepFile } from '../src/runtime/browser-files.ts'
import { createCommandRunner } from '../src/view/command-runner.ts'

interface Call {
    readonly isFile: boolean
    readonly name: string | null
    readonly size: number | null
}

const calls: Call[] = []

async function receiveSave(file: File) {
    calls.push({
        isFile: file instanceof File,
        name: file instanceof File ? file.name : null,
        size: file instanceof File ? file.size : null,
    })
    return logic.ok({ size: file.size })
}

const mutations = logic.createMutationRegistry({
    id: 'saves',
    mutations: { upload: { run: receiveSave, invalidates: [] } },
})

const settle = async () => {
    for (let i = 0; i < 20; i += 1)
        await new Promise((resolve) => setTimeout(resolve, 0))
}

const results: unknown[] = []
const runner = createCommandRunner<unknown, KitCommand>(
    {} as never,
    (msg) => results.push(msg),
    null
)

/** Runs one `uploadFile` and returns the calls it made and the result it gave. */
async function upload(file: DroppedFile) {
    const before = calls.length
    results.length = 0
    runner.run([
        logic.uploadFile({
            file,
            mutation: mutations.upload,
            accept: ['.dsv', '.sav'],
            maxBytes: 1_048_576,
            toMessage: (result: unknown) => result,
        }),
    ])
    await settle()
    return { calls: calls.slice(before), results: [...results] }
}

const bytes = (size: number) => new Uint8Array(size)

const big = await upload(keepFile(new File([bytes(2_097_152)], 'big.dsv')))
const notes = await upload(keepFile(new File(['just notes'], 'notes.txt')))
const upper = await upload(keepFile(new File([bytes(16)], 'GAME.DSV')))
const gone = await upload({ ref: 'file:gone', name: 'game.dsv', size: 16 })

results.length = 0
runner.run([
    logic.readFile({
        file: keepFile(new File([bytes(2_097_152)], 'big.json')),
        as: 'text',
        maxBytes: 1_048_576,
        toMessage: (result: unknown) => result,
    }),
])
await settle()
const readBig = [...results]

console.log(JSON.stringify({ big, notes, upper, gone, readBig }))
