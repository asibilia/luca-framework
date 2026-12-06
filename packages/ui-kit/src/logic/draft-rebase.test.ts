import { describe, expect, it } from 'bun:test'

import { caughtUpWith, rebaseDraft } from './draft-rebase.ts'

describe("rebaseDraft (SaveConflict: the user's edits on top of the newer server value)", () => {
    it('keeps my edits, takes their untouched changes, flags overlaps', () => {
        const base = { head: 'a', chest: 'b', weapon: 'c' }
        const mine = { head: 'x', chest: 'b', weapon: 'm' }
        const theirs = { head: 'a', chest: 'y', weapon: 't' }
        const r = rebaseDraft({ base, mine, theirs })
        expect(r.merged).toEqual({ head: 'x', chest: 'y', weapon: 'm' })
        expect(r.kept).toEqual(['head', 'weapon'])
        expect(r.took).toEqual(['chest'])
        expect(r.overrode).toEqual(['weapon'])
        expect(r.unchanged).toBe(false)
    })

    it('reports nothing left to save when the server already has my edits', () => {
        const r = rebaseDraft({
            base: { head: 'a' },
            mine: { head: null },
            theirs: { head: null },
        })
        expect(r.unchanged).toBe(true)
    })

    it('waits for a refetch that reached the conflicting version', () => {
        expect(
            caughtUpWith({
                conflict: { actual_version: 3 },
                server: { version: 2 },
            })
        ).toBe(false)
        expect(
            caughtUpWith({
                conflict: { actual_version: 3 },
                server: { version: 3 },
            })
        ).toBe(true)
    })
})
