import { runEffectResult } from '@alecsibilia/ui-kit/server'
import { fakeR2 } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'
import { Effect, Layer } from 'effect'

import { submitArchitectureFeedbackProgram } from './architecture.programs.ts'

import { callProgram, fakeAppEnv } from '../../../tests/support/fake-app-env.ts'
import { FeedbackWriteError } from '../../schemas/architecture.schema.ts'
import {
    FEEDBACK_LATEST_KEY,
    FeedbackStore,
} from '../services/architecture.services.ts'

describe('architecture feedback programs', () => {
    it('submits through a swappable FeedbackStore test Layer, typed FeedbackWriteError on failure', async () => {
        const captured: unknown[] = []
        const fakeFeedbackLayer = Layer.succeed(
            FeedbackStore,
            FeedbackStore.of({
                save: (input) => {
                    if (input.notes === 'fail write') {
                        return Effect.fail(
                            new FeedbackWriteError({ message: 'Disk full' })
                        )
                    }
                    captured.push(input)
                    return Effect.succeed({
                        submitted_at: Date.UTC(2026, 11, 3, 22, 30),
                        latest_path: 'feedback/latest.json',
                        archive_path: 'feedback/2026-12-03T22-30-00-000Z.json',
                        comment_count: 1,
                        modified_count: 1,
                    })
                },
            })
        )
        const okRes = await runEffectResult({
            effect: submitArchitectureFeedbackProgram({
                notes: 'Looks clean',
                feedback_comments: [
                    {
                        snippet_id: 'snip-1',
                        filename: 'App.tsx',
                        line: 12,
                        text: 'Nice',
                    },
                ],
                modified_snippets: [],
            }),
            layer: fakeFeedbackLayer,
        })
        expect(okRes._tag).toBe('Ok')
        expect(captured.length).toBe(1)

        const errRes = await runEffectResult({
            effect: submitArchitectureFeedbackProgram({
                notes: 'fail write',
                feedback_comments: [],
                modified_snippets: [],
            }),
            layer: fakeFeedbackLayer,
        })
        expect(errRes).toEqual({
            _tag: 'Err',
            error: { _tag: 'FeedbackWriteError', message: 'Disk full' },
        })
    })

    it('writes feedback to R2 as an archive copy and latest.json; a missing field is ValidationFailed', async () => {
        const bucket = fakeR2()
        const { result } = await callProgram(
            submitArchitectureFeedbackProgram({
                notes: 'hi',
                feedback_comments: [],
                modified_snippets: [],
            }),
            { env: fakeAppEnv({ FEEDBACK: bucket }) }
        )
        if (result._tag !== 'Ok') throw new Error('expected a receipt')
        expect([...bucket.objects.keys()].sort()).toEqual(
            [result.value.archive_path, FEEDBACK_LATEST_KEY].sort()
        )
        expect(
            JSON.parse(bucket.objects.get(FEEDBACK_LATEST_KEY) ?? '{}').notes
        ).toBe('hi')

        const missing = await callProgram(submitArchitectureFeedbackProgram({}))
        expect(missing.result).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'ValidationFailed' },
        })
    })
})
