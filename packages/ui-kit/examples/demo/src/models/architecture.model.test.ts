import {
    normalizePathname,
    readStorage,
    resolveRoute,
    scrollToTop,
    writeStorage,
} from '@alecsibilia/ui-kit/logic'
import { story } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import {
    ARCH_TOAST_CLEAR_MS,
    collectFeedbackComments,
    collectModifiedSnippets,
    initialArchitectureModel,
    initArchitecture,
    draftStorageKey,
    DRAFT_KEY_PREFIX,
    localDraftsRead,
    NOTES_KEY,
    updateArchitecture,
    type SnippetSpec,
} from './architecture.model.ts'

import {
    extractFeedbackComments,
    extractSnippet,
} from '../lib/architecture-extract-snippet.ts'

const sampleSnippets: readonly SnippetSpec[] = [
    {
        id: 'snip-model',
        filename: 'packages/app/src/features/planner/planner.model.ts',
        startLine: 10,
        code: 'export function updatePlan(m, msg) {\n  return [m, []];\n}',
    },
    {
        id: 'snip-view',
        filename: 'packages/app/src/App.tsx',
        startLine: 40,
        code: '<Card title="Demo">\n  <Text>Hello</Text>\n</Card>',
    },
]

describe('extractSnippet & extractFeedbackComments', () => {
    it('slices an excerpt with accurate 1-based line numbers', () => {
        const src = [
            'line1',
            'line2',
            'export function target() {',
            '  return 1;',
            '}',
            'after',
        ].join('\n')
        const excerpt = extractSnippet(src, {
            start: 'export function target',
            maxLines: 3,
        })
        expect(excerpt.startLine).toBe(3)
        expect(excerpt.code).toBe('export function target() {\n  return 1;\n}')
    })

    it('extracts both // FEEDBACK: and JSX {/* FEEDBACK: */} comments with original line numbers', () => {
        const edited = [
            '<Card>',
            '  // FEEDBACK: Prefer shorter prop name here',
            '  {/* FEEDBACK: Can Badge accept icon? */}',
            '</Card>',
        ].join('\n')

        const comments = extractFeedbackComments(
            edited,
            'snip-view',
            'App.tsx',
            40
        )
        expect(comments).toEqual([
            {
                snippet_id: 'snip-view',
                filename: 'App.tsx',
                line: 41,
                text: 'Prefer shorter prop name here',
            },
            {
                snippet_id: 'snip-view',
                filename: 'App.tsx',
                line: 42,
                text: 'Can Badge accept icon?',
            },
        ])
    })
})

describe('architecture.model (0ms Foldkit stepped story tests)', () => {
    it('steps through Overview -> Snippets -> Review, Prev, and direct snippet jumps', () => {
        story(updateArchitecture, initialArchitectureModel)
            .expectModel((m) => expect(m.step).toEqual({ _tag: 'Overview' }))
            // Prev on Overview is a no-op
            .send({ _tag: 'PrevStep', totalSnippets: 2 })
            .expectCommands([])
            // Next -> Snippet 0 -> Snippet 1 -> Review
            .send({ _tag: 'NextStep', totalSnippets: 2 })
            .expectModel((m) =>
                expect(m.step).toEqual({ _tag: 'Snippet', index: 0 })
            )
            .expectCommands([scrollToTop()])
            .send({ _tag: 'NextStep', totalSnippets: 2 })
            .expectModel((m) =>
                expect(m.step).toEqual({ _tag: 'Snippet', index: 1 })
            )
            .send({ _tag: 'NextStep', totalSnippets: 2 })
            .expectModel((m) => expect(m.step).toEqual({ _tag: 'Review' }))
            // Next on Review is a no-op
            .send({ _tag: 'NextStep', totalSnippets: 2 })
            .expectCommands([])
            // Prev from Review goes to last snippet
            .send({ _tag: 'PrevStep', totalSnippets: 2 })
            .expectModel((m) =>
                expect(m.step).toEqual({ _tag: 'Snippet', index: 1 })
            )
            // Direct jump to snippet by id
            .send({
                _tag: 'JumpedToSnippet',
                snippetId: 'snip-model',
                snippets: sampleSnippets,
            })
            .expectModel((m) =>
                expect(m.step).toEqual({ _tag: 'Snippet', index: 0 })
            )
            .expectCommands([scrollToTop()])
    })

    it('tracks snippet edits & resets while preserving drafts across step changes', () => {
        const original = sampleSnippets[0]!.code
        const edited = `${original}\n// FEEDBACK: Love the pure tuple return`

        story(updateArchitecture, initialArchitectureModel)
            .send({ _tag: 'NextStep', totalSnippets: 2 })
            .send({
                _tag: 'SnippetEdited',
                snippetId: 'snip-model',
                code: edited,
                originalCode: original,
            })
            .expectModel((m) => expect(m.drafts['snip-model']).toBe(edited))
            .expectCommands([
                writeStorage({
                    key: draftStorageKey('snip-model'),
                    value: edited,
                }),
            ])
            // Step away and back — draft persists
            .send({ _tag: 'NextStep', totalSnippets: 2 })
            .send({ _tag: 'PrevStep', totalSnippets: 2 })
            .expectModel((m) => expect(m.drafts['snip-model']).toBe(edited))
            // Reset clears draft
            .send({ _tag: 'SnippetReset', snippetId: 'snip-model' })
            .expectModel((m) => expect(m.drafts['snip-model']).toBeUndefined())
            .expectCommands([
                writeStorage({
                    key: draftStorageKey('snip-model'),
                    value: null,
                }),
            ])
    })

    it('blocks empty submit, submits extracted feedback comments & notes, and handles receipt', () => {
        const original = sampleSnippets[0]!.code
        const edited = `${original}\n// FEEDBACK: Add helper for command batching`

        const s = story(updateArchitecture, initialArchitectureModel)
            .send({ _tag: 'SubmitRequested', snippets: sampleSnippets })
            .expectModel((m) => {
                expect(m.submitState._tag).toBe('Idle')
                expect(m.toast._tag).toBe('Error')
            })
            .expectCommands([
                { _tag: 'DebounceToastClear', delayMs: ARCH_TOAST_CLEAR_MS },
            ])
            .send({
                _tag: 'SnippetEdited',
                snippetId: 'snip-model',
                code: edited,
                originalCode: original,
            })
            .send({
                _tag: 'NotesChanged',
                notes: 'Stepped workbench is much cleaner.',
            })
            .send({ _tag: 'SubmitRequested', snippets: sampleSnippets })
            .expectModel((m) => expect(m.submitState._tag).toBe('Submitting'))
            .expectCommands([
                {
                    _tag: 'SubmitFeedback',
                    payload: {
                        notes: 'Stepped workbench is much cleaner.',
                        feedback_comments: collectFeedbackComments(
                            sampleSnippets,
                            {
                                'snip-model': edited,
                            }
                        ),
                        modified_snippets: collectModifiedSnippets(
                            sampleSnippets,
                            {
                                'snip-model': edited,
                            }
                        ),
                    },
                },
            ])
            .send({ _tag: 'SubmitRequested', snippets: sampleSnippets })
            .expectCommands([])
            .send({
                _tag: 'SubmitFinished',
                result: {
                    _tag: 'Ok',
                    value: {
                        submitted_at: Date.UTC(2026, 11, 4, 19, 15),
                        latest_path: 'feedback/latest.json',
                        archive_path: 'feedback/2026-12-04T19-15-00-000Z.json',
                        comment_count: 1,
                        modified_count: 1,
                    },
                },
            })
            .expectModel((m) => {
                expect(m.submitState._tag).toBe('Submitted')
                expect(m.toast._tag).toBe('Saved')
            })
            .expectCommands([
                { _tag: 'DebounceToastClear', delayMs: ARCH_TOAST_CLEAR_MS },
            ])

        expect(s.model().notes).toBe('Stepped workbench is much cleaner.')
    })
})

describe('architecture init Command (local drafts, no onReady)', () => {
    it('starts empty with one StorageRead of the notes + every draft key (by prefix, not from query data), and adopts what it read', () => {
        const [model, commands] = initArchitecture()
        expect(model).toEqual(initialArchitectureModel)
        expect(commands).toEqual([
            readStorage({
                keys: [NOTES_KEY],
                toMessage: localDraftsRead,
                prefixes: [DRAFT_KEY_PREFIX],
            }),
        ])

        story(updateArchitecture, model)
            .send(
                localDraftsRead({
                    [draftStorageKey('snip-view')]: '// edited',
                    [NOTES_KEY]: 'hi',
                    'other:key': 'x',
                })
            )
            .expectModel((m) => {
                expect(m.drafts).toEqual({ 'snip-view': '// edited' })
                expect(m.notes).toBe('hi')
            })
            .expectCommands([])
    })

    it('keeps edits made before the stored drafts arrive, and clears notes storage when emptied', () => {
        story(updateArchitecture, initialArchitectureModel)
            .send({
                _tag: 'SnippetEdited',
                snippetId: 'snip-view',
                code: '// typed first',
                originalCode: 'x',
            })
            .send(
                localDraftsRead({ [draftStorageKey('snip-view')]: '// stored' })
            )
            .expectModel((m) =>
                expect(m.drafts['snip-view']).toBe('// typed first')
            )
            .send({ _tag: 'NotesChanged', notes: 'n' })
            .expectCommands([writeStorage({ key: NOTES_KEY, value: 'n' })])
            .send({ _tag: 'NotesChanged', notes: '' })
            .expectCommands([writeStorage({ key: NOTES_KEY, value: null })])
    })

    it('decides a failed SubmitFinished in update', () => {
        story(updateArchitecture, initialArchitectureModel)
            .send({
                _tag: 'SubmitFinished',
                result: {
                    _tag: 'Err',
                    error: { _tag: 'FeedbackWriteError', message: 'R2 down' },
                },
            })
            .expectModel((m) => {
                expect(m.submitState).toEqual({
                    _tag: 'Failed',
                    message: 'R2 down',
                })
                expect(m.toast).toEqual({ _tag: 'Error', message: 'R2 down' })
            })
    })
})

describe('@our/kit router helpers', () => {
    it('normalizes pathnames and resolves typed routes with fallback', () => {
        const routes = ['/', '/architecture'] as const
        expect(normalizePathname('/architecture/')).toBe('/architecture')
        expect(normalizePathname('/architecture?tab=1#top')).toBe(
            '/architecture'
        )
        expect(
            resolveRoute({ pathname: '/architecture/', routes, fallback: '/' })
        ).toBe('/architecture')
        expect(
            resolveRoute({ pathname: '/unknown', routes, fallback: '/' })
        ).toBe('/')
    })
})
