/**
 * File Commands and page drop probe, on the browser build of Solid
 * (`bun --conditions=browser <this file>`);
 * `src/view/file-commands.test.ts` asserts on the JSON it prints.
 *
 * Bun has no DOM, so the probe installs a tiny fake `window` (counting its
 * listeners) and `document` (whose `createElement('input')` records
 * `click()`), then drives the kit's real Command and subscription runners:
 * 1. two models subscribe to `fileDrop`; the page keeps one window listener;
 * 2. a file whose name doesn't match `accept` delivers nothing; a matching
 *    one delivers a plain `DroppedFile`;
 * 3. `readFile` reads that file's text, or fails when it is over `maxBytes`;
 * 4. `openFilePicker` clicks a file input inside the same call, and the
 *    picked file can be read the same way;
 * 5. stopping the last `fileDrop` removes the window listener.
 */
import {
    fileDrop,
    openFilePicker,
    readFile,
    type DroppedFile,
    type KitCommand,
} from '../src/logic/index.ts'
import { createSubscriptionRunner } from '../src/runtime/subscription-runner.ts'
import { createCommandRunner } from '../src/view/command-runner.ts'

type Listener = ((event: unknown) => void) | { handleEvent(e: unknown): void }

const windowListeners = new Map<string, Set<Listener>>()
const fakeWindow = {
    addEventListener(type: string, listener: Listener) {
        const set = windowListeners.get(type) ?? new Set<Listener>()
        set.add(listener)
        windowListeners.set(type, set)
    },
    removeEventListener(type: string, listener: Listener) {
        windowListeners.get(type)?.delete(listener)
    },
}
function listenerCount(type?: string): number {
    let count = 0
    for (const [key, set] of windowListeners)
        if (type === undefined || key === type) count += set.size
    return count
}

function mostPerType(): number {
    let most = 0
    for (const set of windowListeners.values()) most = Math.max(most, set.size)
    return most
}

function fileList(files: readonly File[]) {
    return Object.assign([...files], {
        item: (index: number) => files[index] ?? null,
    })
}

const callListener = (listener: Listener, event: unknown) => {
    if (typeof listener === 'function') listener(event)
    else listener.handleEvent(event)
}

/** Drops `file` on the page: runs every window `drop` listener. */
const drop = (file: File) => {
    const event = {
        type: 'drop',
        target: fakeWindow,
        dataTransfer: {
            files: fileList([file]),
            types: ['Files'],
            dropEffect: 'copy',
        },
        preventDefault() {},
        stopPropagation() {},
    }
    for (const listener of [...(windowListeners.get('drop') ?? [])])
        callListener(listener, event)
}

interface FakeInput {
    type: string
    accept: string
    multiple: boolean
    hidden: boolean
    files: ReturnType<typeof fileList> | null
    clicks: number
    style: Record<string, string>
    onchange: ((event: unknown) => void) | null
    oncancel: ((event: unknown) => void) | null
    readonly listeners: Map<string, Set<Listener>>
    click(): void
    addEventListener(type: string, listener: Listener): void
    removeEventListener(type: string, listener: Listener): void
    setAttribute(name: string, value: string): void
    remove(): void
    /** Test-only: the user picks `file` in the dialog. */
    pick(file: File): void
}

const inputs: FakeInput[] = []
const fakeInput = (): FakeInput => {
    const input: FakeInput = {
        type: 'text',
        accept: '',
        multiple: false,
        hidden: false,
        files: null,
        clicks: 0,
        style: {},
        onchange: null,
        oncancel: null,
        listeners: new Map(),
        click() {
            input.clicks += 1
        },
        addEventListener(type, listener) {
            const set = input.listeners.get(type) ?? new Set<Listener>()
            set.add(listener)
            input.listeners.set(type, set)
        },
        removeEventListener(type, listener) {
            input.listeners.get(type)?.delete(listener)
        },
        setAttribute(name, value) {
            Reflect.set(input, name, value)
        },
        remove() {},
        pick(file) {
            input.files = fileList([file])
            const event = { type: 'change', target: input }
            input.onchange?.(event)
            for (const listener of [...(input.listeners.get('change') ?? [])])
                callListener(listener, event)
        },
    }
    inputs.push(input)
    return input
}
const fakeBody = {
    append() {},
    appendChild<T>(node: T): T {
        return node
    },
    removeChild<T>(node: T): T {
        return node
    },
}
const fakeDocument = {
    body: fakeBody,
    documentElement: fakeBody,
    createElement: (tag: string) =>
        tag.toLowerCase() === 'input' ? fakeInput() : { tagName: tag },
}

const globals = globalThis as unknown as Record<string, unknown>
globals.window = fakeWindow
globals.document = fakeDocument

const settle = async () => {
    for (let i = 0; i < 20; i += 1)
        await new Promise((resolve) => setTimeout(resolve, 0))
}

type Msg =
    | { readonly _tag: 'Dropped'; readonly file: DroppedFile }
    | { readonly _tag: 'Picked'; readonly file: DroppedFile }
    | { readonly _tag: 'Read'; readonly result: unknown }

const json = '{"hp":100}'
const seen: Record<string, unknown> = {}

// 1. Two models subscribe to the page drop.
const sentA: Msg[] = []
const sentB: Msg[] = []
const runnerA = createSubscriptionRunner<Msg>({
    send: (msg) => sentA.push(msg),
})
const runnerB = createSubscriptionRunner<Msg>({
    send: (msg) => sentB.push(msg),
})
function dropSub() {
    return fileDrop<Msg>({
        accept: ['.json'],
        toMessage: (file) => ({ _tag: 'Dropped', file }),
    })
}
runnerA.update([dropSub()])
runnerB.update([dropSub()])
seen.dropListenersWithTwo = listenerCount('drop')
seen.mostListenersPerTypeWithTwo = mostPerType()

// 2. A file that doesn't match `accept`, then one that does.
drop(new File(['just notes'], 'notes.txt', { type: 'text/plain' }))
await settle()
seen.sentAfterUnmatched = sentA.length + sentB.length

drop(new File([json], 'export.json', { type: 'application/json' }))
await settle()
const dropped = sentA[0]
seen.droppedA = null
if (dropped?._tag === 'Dropped')
    seen.droppedA = { name: dropped.file.name, size: dropped.file.size }
seen.droppedCountB = sentB.length
const droppedJson = JSON.stringify(dropped)
const droppedRoundTrip = JSON.stringify(JSON.parse(droppedJson))
seen.droppedIsPlainData =
    dropped?._tag === 'Dropped' &&
    droppedRoundTrip === droppedJson &&
    !(dropped.file.ref instanceof Blob)

// 3. readFile on the dropped file.
const commandsSent: Msg[] = []
const commands = createCommandRunner<Msg, KitCommand>(
    {} as never,
    (msg) => commandsSent.push(msg),
    null
)
if (dropped?._tag === 'Dropped') {
    commands.run([
        readFile<Msg>({
            file: dropped.file,
            as: 'text',
            maxBytes: 1000,
            toMessage: (result) => ({ _tag: 'Read', result }),
        }),
    ])
    await settle()
    commands.run([
        readFile<Msg>({
            file: dropped.file,
            as: 'text',
            maxBytes: 3,
            toMessage: (result) => ({ _tag: 'Read', result }),
        }),
    ])
    await settle()
}
const readResult = (msg: Msg | undefined) => {
    if (msg?._tag !== 'Read') return null
    const result = msg.result as {
        readonly _tag: string
        readonly value?: unknown
        readonly error?: { readonly _tag: string }
    }
    return result._tag === 'Ok'
        ? { _tag: 'Ok', value: result.value }
        : { _tag: result._tag, error: result.error?._tag }
}
seen.readWithinLimit = readResult(commandsSent[0])
seen.readOverLimit = readResult(commandsSent[1])

// 4. openFilePicker: the input is clicked inside the same call.
const pickerSent: Msg[] = []
const picker = createCommandRunner<Msg, KitCommand>(
    {} as never,
    (msg) => pickerSent.push(msg),
    null
)
picker.run([
    openFilePicker<Msg>({
        accept: ['.json'],
        toMessage: (file) => ({ _tag: 'Picked', file }),
    }),
])
const fileInputs = inputs.filter((input) => input.type === 'file')
let clicks = 0
for (const input of fileInputs) clicks += input.clicks
seen.fileInputClicksInSameCall = clicks
const lastInput = fileInputs.at(-1)
const pickedFile = new File(['picked text'], 'picked.json')
lastInput?.pick(pickedFile)
await settle()
const picked = pickerSent[0]
seen.picked = null
if (picked?._tag === 'Picked')
    seen.picked = { name: picked.file.name, size: picked.file.size }
if (picked?._tag === 'Picked') {
    picker.run([
        readFile<Msg>({
            file: picked.file,
            as: 'text',
            maxBytes: 1000,
            toMessage: (result) => ({ _tag: 'Read', result }),
        }),
    ])
    await settle()
}
seen.readPicked = readResult(pickerSent[1])

// 5. Stop the subscribers one by one.
runnerA.stop()
seen.dropListenersWithOne = listenerCount('drop')
runnerB.update([])
seen.windowListenersWithNone = listenerCount()

console.log(JSON.stringify(seen))
