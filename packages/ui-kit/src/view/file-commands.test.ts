import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import {
    fileDrop,
    KIT_COMMAND_TAGS,
    openFilePicker,
    readFile,
    type DroppedFile,
} from '../logic/index.ts'

const KIT_DIR = join(import.meta.dir, '..', '..')

let probeOutput: Record<string, unknown> | undefined

/**
 * Runs `testing/file-commands.probe.ts` once under the browser build of
 * Solid (fake window and document inside) and returns the JSON it printed.
 */
function probe(): Record<string, unknown> {
    if (probeOutput) return probeOutput
    const proc = Bun.spawnSync(
        [
            'bun',
            '--conditions=browser',
            join(KIT_DIR, 'testing', 'file-commands.probe.ts'),
        ],
        { cwd: KIT_DIR, stdout: 'pipe', stderr: 'pipe' }
    )
    expect(new TextDecoder().decode(proc.stderr)).toBe('')
    expect(proc.exitCode).toBe(0)
    const text = new TextDecoder().decode(proc.stdout)
    probeOutput = JSON.parse(text) as Record<string, unknown>
    return probeOutput
}

describe('file Commands and page drop', () => {
    it('exports readFile and openFilePicker as first-load kit Commands and fileDrop as a subscription from /logic', () => {
        const file = { ref: 'r1', name: 'export.json', size: 10 } as DroppedFile
        const read = readFile({
            file,
            as: 'text',
            maxBytes: 1000,
            toMessage: (result) => result,
        })
        const pick = openFilePicker({
            accept: ['.json'],
            toMessage: (picked: DroppedFile) => picked.name,
        })
        const sub = fileDrop({
            accept: ['.json'],
            toMessage: (dropped: DroppedFile) => dropped.size,
        })
        expect(KIT_COMMAND_TAGS.has(read._tag)).toBe(true)
        expect(KIT_COMMAND_TAGS.has(pick._tag)).toBe(true)
        expect(KIT_COMMAND_TAGS.has(sub._tag)).toBe(false)
        expect(typeof sub.key).toBe('string')
    })

    it('readFile delivers the file text within maxBytes, and a FileTooLarge error over it', () => {
        const out = probe()
        expect(out.readWithinLimit).toEqual({
            _tag: 'Ok',
            value: '{"hp":100}',
        })
        expect(out.readOverLimit).toEqual({
            _tag: 'Err',
            error: 'FileTooLarge',
        })
        expect(out.readPicked).toEqual({ _tag: 'Ok', value: 'picked text' })
    })

    it('openFilePicker clicks a file input inside the same call, and the picked file arrives as a DroppedFile', () => {
        const out = probe()
        expect(out.fileInputClicksInSameCall).toBe(1)
        expect(out.picked).toEqual({ name: 'picked.json', size: 11 })
    })

    it('fileDrop shares one window drop listener across subscribers and removes it when the last one stops', () => {
        const out = probe()
        expect(out.dropListenersWithTwo).toBe(1)
        expect(out.mostListenersPerTypeWithTwo).toBe(1)
        expect(out.droppedA).toEqual({ name: 'export.json', size: 10 })
        expect(out.droppedCountB).toBe(1)
        expect(out.droppedIsPlainData).toBe(true)
        expect(out.dropListenersWithOne).toBe(1)
        expect(out.windowListenersWithNone).toBe(0)
    })

    it('fileDrop delivers nothing for a dropped file whose name does not match accept', () => {
        expect(probe().sentAfterUnmatched).toBe(0)
    })

    it('the README says a file dropped before the page is ready opens in the browser', () => {
        const readme = readFileSync(join(KIT_DIR, 'README.md'), 'utf8')
        expect(readme).toContain('fileDrop')
        expect(readme).toMatch(
            /dropped before the page[^.]*opens in the browser/i
        )
    })
})
