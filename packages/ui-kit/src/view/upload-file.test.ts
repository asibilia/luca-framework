import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import * as logic from '../logic/index.ts'
import { runViewProbe } from '../test/index.ts'

const KIT_DIR = join(import.meta.dir, '..', '..')

interface Call {
    readonly isFile: boolean
    readonly name: string | null
    readonly size: number | null
}

interface Run {
    readonly calls: readonly Call[]
    readonly results: readonly unknown[]
}

interface ProbeOutput {
    readonly big: Run
    readonly notes: Run
    readonly upper: Run
    readonly gone: Run
    readonly readBig: readonly unknown[]
}

let probeOutput: ProbeOutput | undefined

/**
 * Runs `testing/upload-file.probe.ts` once under the browser build of
 * Solid and returns the JSON it printed.
 */
function probe(): ProbeOutput {
    if (probeOutput) return probeOutput
    const proc = Bun.spawnSync(
        [
            'bun',
            '--conditions=browser',
            join(KIT_DIR, 'testing', 'upload-file.probe.ts'),
        ],
        { cwd: KIT_DIR, stdout: 'pipe', stderr: 'pipe' }
    )
    expect(new TextDecoder().decode(proc.stderr)).toBe('')
    expect(proc.exitCode).toBe(0)
    probeOutput = JSON.parse(new TextDecoder().decode(proc.stdout))
    if (!probeOutput) throw new Error('the probe printed nothing')
    return probeOutput
}

const file: logic.DroppedFile = {
    ref: 'file:1',
    name: 'game.dsv',
    size: 524_288,
}

const mutations = logic.createMutationRegistry({
    id: 'saves',
    mutations: {
        upload: {
            run: async (raw: File) => logic.ok({ size: raw.size }),
            invalidates: [],
        },
    },
})

const args = {
    file,
    mutation: mutations.upload,
    accept: ['.dsv', '.sav'],
    maxBytes: 1_048_576,
    toMessage: (result: unknown) => result,
}

/** The text of the README section that starts with `heading`, up to the next `## `. */
function section({ text, heading }: { text: string; heading: string }) {
    const start = text.indexOf(heading)
    expect(start).toBeGreaterThan(-1)
    const end = text.indexOf('\n## ', start + heading.length)
    return text.slice(start, end === -1 ? undefined : end)
}

describe('uploadFile', () => {
    it('returns an UploadFile Command carrying its arguments', () => {
        const command = logic.uploadFile(args)
        expect(command._tag).toBe('UploadFile')
        expect(command).toMatchObject({
            file,
            mutation: mutations.upload,
            accept: ['.dsv', '.sav'],
            maxBytes: 1_048_576,
        })
        expect(logic.KIT_COMMAND_TAGS.has('UploadFile')).toBe(true)
    })

    it('throws at the call for a maxBytes outside 1 to 10485760 and for an accept that is empty or not suffixes', () => {
        expect(() =>
            logic.uploadFile({ ...args, maxBytes: 20_000_000 })
        ).toThrow(
            "uploadFile: maxBytes 20000000 is above the kit's 10485760-byte ceiling."
        )
        expect(() => logic.uploadFile({ ...args, maxBytes: 0 })).toThrow(
            'uploadFile: maxBytes must be a whole number from 1 to 10485760; got 0.'
        )
        expect(() => logic.uploadFile({ ...args, maxBytes: 1.5 })).toThrow(
            'uploadFile: maxBytes must be a whole number from 1 to 10485760; got 1.5.'
        )
        expect(() => logic.uploadFile({ ...args, accept: [] })).toThrow(
            'uploadFile: accept must list at least one file name suffix.'
        )
        expect(() =>
            logic.uploadFile({ ...args, accept: ['image/png'] })
        ).toThrow(
            'uploadFile: accept entry "image/png" is not a file name suffix (start it with ".").'
        )
    })

    it('a 524288-byte game.dsv dropped on a DropZone reaches the server function as that File, and toMessage gets its Ok', () => {
        const out = runViewProbe({
            probe: join(KIT_DIR, 'testing/view-probe/upload.view.probe.tsx'),
        }) as { calls: Call[]; results: unknown[] }
        expect(out.calls).toEqual([
            { isFile: true, name: 'game.dsv', size: 524_288 },
        ])
        expect(out.results).toEqual([
            { _tag: 'Ok', value: { name: 'game.dsv', size: 524_288 } },
        ])
    })

    it('a 2097152-byte big.dsv over maxBytes 1048576 is never sent, and toMessage gets FileTooLarge', () => {
        const { big } = probe()
        expect(big.calls).toEqual([])
        expect(big.results).toEqual([
            {
                _tag: 'Err',
                error: {
                    _tag: 'FileTooLarge',
                    name: 'big.dsv',
                    size: 2_097_152,
                    max_bytes: 1_048_576,
                    message:
                        'file "big.dsv" is 2097152 bytes; the limit is 1048576.',
                },
            },
        ])
    })

    it('notes.txt is never sent and gets FileTypeRefused; GAME.DSV matches the suffixes in any case and is sent', () => {
        const { notes, upper } = probe()
        expect(notes.calls).toEqual([])
        expect(notes.results).toEqual([
            {
                _tag: 'Err',
                error: {
                    _tag: 'FileTypeRefused',
                    name: 'notes.txt',
                    accept: ['.dsv', '.sav'],
                    message: 'file "notes.txt" is not one of: .dsv, .sav.',
                },
            },
        ])
        expect(upper.calls).toEqual([
            { isFile: true, name: 'GAME.DSV', size: 16 },
        ])
        expect(upper.results).toEqual([{ _tag: 'Ok', value: { size: 16 } }])
    })

    it('a DroppedFile whose kept File is gone gives FileNotFound and calls nothing', () => {
        const { gone } = probe()
        expect(gone.calls).toEqual([])
        expect(gone.results).toEqual([
            { _tag: 'Err', error: { _tag: 'FileNotFound' } },
        ])
    })
})

describe('readFile over maxBytes', () => {
    it('gives the shared FileTooLarge shape for a 2097152-byte big.json over 1048576', () => {
        expect(probe().readBig).toEqual([
            {
                _tag: 'Err',
                error: {
                    _tag: 'FileTooLarge',
                    name: 'big.json',
                    size: 2_097_152,
                    max_bytes: 1_048_576,
                    message:
                        'file "big.json" is 2097152 bytes; the limit is 1048576.',
                },
            },
        ])
    })
})

describe('upload docs', () => {
    it('the README documents uploadFile and decodeUpload, the ceiling, both messages and the JS-off limit, and lists the new exports', () => {
        const readme = readFileSync(join(KIT_DIR, 'README.md'), 'utf8')
        const files = section({
            text: readme,
            heading: '## Files the player brings',
        })
        expect(files).toContain('uploadFile')
        expect(files).toContain('decodeUpload')
        expect(files).toMatch(/10,?485,?760/)
        expect(files).toContain('bytes; the limit is')
        expect(files).toContain('is not one of:')
        for (const sentence of files.split(/(?<=\.)\s/))
            if (sentence.includes('never uploaded'))
                expect(sentence).toContain('uploadFile')
        expect(files).toContain(
            "Uploads need JS: uploadFile is a Command, so with JS off a page can't upload a file. This is an accepted limit."
        )
        const lines = readme.split('\n')
        const row = (subpath: string) =>
            lines.find((line) => line.startsWith(`| \`${subpath}\` |`)) ?? ''
        expect(row('/logic')).toContain('uploadFile')
        expect(row('/server')).toContain('decodeUpload')
    })

    it("the rules guide's kit error list names FileTooLarge and FileTypeRefused", () => {
        const rules = readFileSync(
            join(KIT_DIR, 'docs', 'ui-kit-rules.md'),
            'utf8'
        )
        const errors = section({ text: rules, heading: '## Data and errors' })
        expect(errors).toContain('FileTooLarge')
        expect(errors).toContain('FileTypeRefused')
    })
})
