import { describe, expect, it } from 'bun:test'

import { stageName, stageResourceNames } from './stage.ts'

describe('stage names', () => {
    it('production names are bare; a PR preview suffixes every resource; the first D1 database takes the app name', () => {
        expect(stageName({ base: 'fixture-app', stage: 'prod' })).toBe(
            'fixture-app'
        )
        expect(stageName({ base: 'fixture-app', stage: 'pr-12' })).toBe(
            'fixture-app-pr-12'
        )
        const names = (stage: string) =>
            stageResourceNames({
                name: 'fixture-app',
                d1: ['DB', 'LOGS'],
                r2: ['FILES'],
                stage,
            })
        expect(names('prod')).toEqual({
            worker: 'fixture-app',
            d1: { DB: 'fixture-app', LOGS: 'fixture-app-logs' },
            r2: { FILES: 'fixture-app-files' },
        })
        expect(names('pr-12')).toEqual({
            worker: 'fixture-app-pr-12',
            d1: { DB: 'fixture-app-pr-12', LOGS: 'fixture-app-logs-pr-12' },
            r2: { FILES: 'fixture-app-files-pr-12' },
        })
    })
})
