import { describe, expect, test } from 'bun:test'

import { changedPackages, changesetText } from './changeset'
import { decideSteps, type EngineAction } from './decide'
import {
    branchCreated,
    launchPrompt,
    rulesLensPrompt,
    saysEngineAddsChangeset,
    sentences,
    TICKET,
    testWriterFixed,
    toFinalFix,
    toImplementer,
    toLenses,
    toTestWriter,
} from './decide-changesets-helpers'

import type { JournalEntry } from '../journal/journal-record'
import {
    intakePassed,
    RUN_BRANCH,
    ticketBuilt,
    withInstalls,
} from '../testing/build-fixtures'
import { finalReviewClean } from '../testing/final-review-fixtures'
import { recordsFrom } from '../testing/intake-fixtures'

/**
 * Seam 1, agents and changesets (#507): in a repo with
 * `.changeset/config.json`, the engine writes the run's one changeset at PR
 * time, so the agents that write files are told not to write one, and the
 * rules lens is told the engine adds it.
 */

/** Some sentence tells the agent not to write a changeset. */
const saysNoChangesets = (prompt: string): boolean =>
    sentences(prompt).some((sentence) =>
        /\b(don't|do not|never)\b[^.]*\b(write|add|create)\b[^.]*\bchangesets?\b/i.test(
            sentence
        )
    )

// Each test checks the repo without changesets too: its prompts say
// nothing about changesets, so the text comes from the changesets config.
describe('agents in a repo with changesets (#507)', () => {
    test("the test-writer's prompt says not to write changesets, only in a repo with changesets", () => {
        expect(
            saysNoChangesets(launchPrompt(toTestWriter({ changesets: true })))
        ).toBe(true)
        expect(launchPrompt(toTestWriter({ changesets: false }))).not.toMatch(
            /changeset/i
        )
    })

    test("the implementer's prompt says not to write changesets, only in a repo with changesets", () => {
        expect(
            saysNoChangesets(launchPrompt(toImplementer({ changesets: true })))
        ).toBe(true)
        expect(launchPrompt(toImplementer({ changesets: false }))).not.toMatch(
            /changeset/i
        )
    })

    test("the final review's test-writer fixer is told not to write changesets, only in a repo with changesets", () => {
        const prompt = launchPrompt(toFinalFix({ changesets: true }))
        expect(prompt).toContain("fixing the final review's test findings")
        expect(saysNoChangesets(prompt)).toBe(true)
        expect(launchPrompt(toFinalFix({ changesets: false }))).not.toMatch(
            /changeset/i
        )
    })

    test("the final review's implementer fixer is told not to write changesets, only in a repo with changesets", () => {
        const prompt = launchPrompt([
            ...toFinalFix({ changesets: true }),
            testWriterFixed(),
        ])
        expect(prompt).toContain("fixing the final review's code findings")
        expect(saysNoChangesets(prompt)).toBe(true)
        expect(
            launchPrompt([
                ...toFinalFix({ changesets: false }),
                testWriterFixed(),
            ])
        ).not.toMatch(/changeset/i)
    })

    test("the rules lens is told the engine adds the run's changeset at PR time, only in a repo with changesets", () => {
        expect(
            saysEngineAddsChangeset(
                rulesLensPrompt(toLenses({ changesets: true }))
            )
        ).toBe(true)
        expect(
            saysEngineAddsChangeset(
                rulesLensPrompt(toLenses({ changesets: false }))
            )
        ).toBe(false)
    })
})

/**
 * The steps once ticket #11 is pushed and the final review passed, on a spec
 * with these labels besides `ready-for-agent`, and these entries after.
 */
const stepsBeforePr = ({
    changesets,
    labels,
    after,
}: {
    changesets: boolean
    labels: string[]
    after?: JournalEntry[]
}): EngineAction[] =>
    decideSteps({
        records: recordsFrom({
            entries: [
                ...intakePassed({ tickets: [TICKET] }).map(
                    (entry): JournalEntry =>
                        entry.kind === 'spec_snapshot'
                            ? {
                                  ...entry,
                                  content: {
                                      ...entry.content,
                                      spec: {
                                          ...entry.content.spec,
                                          labels: [
                                              'ready-for-agent',
                                              ...labels,
                                          ],
                                      },
                                  },
                              }
                            : entry
                ),
                ...withInstalls({
                    entries: [
                        branchCreated({ changesets }),
                        ...ticketBuilt({ ticket: 11 }),
                        ...finalReviewClean(),
                        ...(after ?? []),
                    ],
                }),
            ],
        }),
    })

const MATH = { name: '@practice/math', dir: 'packages/math' }
const TEXT = { name: '@practice/text', dir: 'packages/text' }

// Moved from `run-changeset.e2e.test.ts` (#566): the label's bump, the
// summary, and the packages are decisions on plain data. The changeset a
// real run commits to origin is still checked end to end there.
describe("the run's changeset (#461)", () => {
    test("once the final review passes, a repo with changesets writes the run's changeset before the PR: a patch with no release label, summed up by the spec's title and link", () => {
        expect(stepsBeforePr({ changesets: true, labels: [] })).toEqual([
            {
                type: 'write_changeset',
                branch: RUN_BRANCH,
                bump: 'patch',
                summary:
                    'Practice spec ([#10](https://github.com/acme/app/issues/10))',
                message: 'chore: add the changeset for #10 Practice spec',
            },
        ])
    })

    test('each release label names its bump; release:none names none', () => {
        const bumps = [
            'release:major',
            'release:minor',
            'release:patch',
            'release:none',
        ].map((label) =>
            stepsBeforePr({ changesets: true, labels: [label] }).map((step) =>
                step.type === 'write_changeset' ? step.bump : step.type
            )
        )

        expect(bumps).toEqual([['major'], ['minor'], ['patch'], ['none']])
    })

    test('a repo without changesets opens the PR with no changeset step, whatever the label', () => {
        expect(
            stepsBeforePr({ changesets: false, labels: ['release:minor'] }).map(
                ({ type }) => type
            )
        ).toEqual(['open_pull_request'])
    })

    test('once the changeset is written, the PR is opened, and no second changeset', () => {
        expect(
            stepsBeforePr({
                changesets: true,
                labels: ['release:minor'],
                after: [
                    {
                        kind: 'changeset_written',
                        ticket: null,
                        role: null,
                        content: {
                            path: '.changeset/luca-spec-10-run.md',
                            bump: 'minor',
                            packages: ['@practice/math'],
                            sha: 'c1',
                        },
                    },
                ],
            }).map(({ type }) => type)
        ).toEqual(['open_pull_request'])
    })

    test('it names every package the run changed, once each and sorted, and only those', () => {
        expect(
            changedPackages({
                packages: [MATH, TEXT],
                files: [
                    'packages/text/index.ts',
                    'packages/math/index.ts',
                    'packages/math/double.ts',
                    'src/sum.ts',
                    '.changeset/add-double.md',
                ],
                ignore: [],
            })
        ).toEqual(['@practice/math', '@practice/text'])
        expect(
            changedPackages({
                packages: [MATH, TEXT],
                files: ['packages/math/index.ts'],
                ignore: [],
            })
        ).toEqual(['@practice/math'])
    })

    test('packages the changesets config ignores, by name or glob, are left out', () => {
        const files = ['packages/math/index.ts', 'packages/text/index.ts']

        expect(
            changedPackages({
                packages: [MATH, TEXT],
                files,
                ignore: ['@practice/text'],
            })
        ).toEqual(['@practice/math'])
        expect(
            changedPackages({
                packages: [MATH, TEXT],
                files,
                ignore: ['@practice/*'],
            })
        ).toEqual([])
    })

    test('its text names each package with the bump, then the summary', () => {
        expect(
            changesetText({
                packages: ['@practice/math', '@practice/text'],
                bump: 'major',
                summary:
                    'Practice spec ([#10](https://github.com/acme/app/issues/10))',
            })
        ).toBe(
            '---\n"@practice/math": major\n"@practice/text": major\n---\n\nPractice spec ([#10](https://github.com/acme/app/issues/10))\n'
        )
    })
})
