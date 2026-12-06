import { describe, expect, it } from 'bun:test'

import {
    initPlanNotes,
    notesSyncBadge,
    updatePlanNotes,
} from './plan-notes.model.ts'

describe('plan-notes.model', () => {
    it('status Messages only; a `saved` frame of the notes doc refetches the saved copy', () => {
        let [m, cmds] = updatePlanNotes(initPlanNotes('voltar-main'), {
            _tag: 'CollabStatusChanged',
            status: 'ReadOnly',
        })
        expect(notesSyncBadge(m).label).toBe('Live · read-only')
        expect(cmds).toEqual([])
        ;[m, cmds] = updatePlanNotes(m, { _tag: 'DocSaved', doc: 'notes' })
        expect(cmds).toEqual([
            {
                _tag: 'Refetch',
                queryId: 'planCollab/notes',
                inputKey: '"voltar-main"',
            },
        ])
        ;[m, cmds] = updatePlanNotes(m, { _tag: 'DocSaved', doc: 'other' })
        expect(cmds).toEqual([])
    })
})
