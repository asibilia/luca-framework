import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { decide } from './decide'

import type { EngineConfig } from '../config/engine-config'
import type { IntakeProblem } from '../intake/intake-schemas'
import { recordsFrom, specIssue, ticketIssue } from '../testing/intake-fixtures'
import type { TrackerIssue } from '../tracker/tracker'

const CONFIG: EngineConfig = {
    checks: { test: 'bun test' },
    test_file_patterns: ['**/*.test.ts'],
    test_setup_files: [],
    rule_files: [],
}

const PIN = 'pin the exact text'
const UNTESTABLE =
    'no agent can check this; move it out of the acceptance criteria'
const UNCHANGED =
    "describes behaviour that doesn't change, so no test can fail first; move it out of the acceptance criteria (for example into the ticket's notes)"

/** Intake's problems for a spec #10 with these tickets; none when it passes. */
const problemsFor = ({
    spec = specIssue({ number: 10 }),
    tickets,
}: {
    spec?: TrackerIssue
    tickets: TrackerIssue[]
}): IntakeProblem[] => {
    const action = decide({
        records: recordsFrom({
            entries: [
                {
                    kind: 'run_started',
                    ticket: null,
                    role: null,
                    content: { spec_number: 10, config: CONFIG },
                },
                {
                    kind: 'intake_read',
                    ticket: null,
                    role: null,
                    content: {
                        spec,
                        sub_tickets: tickets,
                        outside_blockers: [],
                    },
                },
            ],
        }),
    })
    return action.type === 'refuse_intake' ? action.problems : []
}

/** One open ticket per criterion, numbered from 11. */
const oneTicketEach = (criteria: string[]): TrackerIssue[] =>
    criteria.map((criterion, index) =>
        ticketIssue({ number: 11 + index, criteria: [criterion] })
    )

/** Each ticket refused once, with a message quoting its criterion. */
const quoting = (criteria: string[]) =>
    criteria.map((criterion, index) => ({
        ticket: 11 + index,
        missing: [expect.stringContaining(criterion)],
    }))

const messages = (problems: IntakeProblem[]): string[] =>
    problems.flatMap(({ missing }) => missing)

describe('decision step: intake checks acceptance criteria', () => {
    test('only the checkbox lines under Acceptance criteria are checked, not the spec or What to build', () => {
        const problems = problemsFor({
            spec: specIssue({
                number: 10,
                testing_decisions: '- e.g. test <thing> N times, TBD.',
            }),
            tickets: [
                ticketIssue({
                    number: 11,
                    what_to_build: 'Shows <name>, e.g. TODO.',
                    criteria: ['It works', 'Retries N times'],
                }),
            ],
        })

        expect(problems).toEqual([
            {
                ticket: 11,
                missing: [expect.stringContaining('Retries N times')],
            },
        ])
        expect(messages(problems)[0]).toContain(PIN)
    })

    test('each placeholder form in a criterion is refused, quoted, with pin the exact text', () => {
        const criteria = [
            'Shows the <name> of the run',
            'Lists the tools, e.g. git',
            'Lists git, bun, etc.',
            'The limit is TBD',
            'TODO: pick the wording',
            'Prints Working... while it runs',
            'Prints Working… while it runs',
            'Retries N times',
            'Waits M seconds',
            'Moves X to the end',
            'Sets Y as the default',
        ]

        const problems = problemsFor({ tickets: oneTicketEach(criteria) })

        expect(problems).toEqual(quoting(criteria))
        for (const message of messages(problems)) {
            expect(message).toContain(PIN)
        }
    })

    test('placeholders inside quotes and code spans are refused too', () => {
        const criteria = [
            'Prints "Round N of 3" in the log',
            'Prints `Hello, <name>` on start',
            'The help reads "Use e.g. --force"',
            'The CLI accepts `luca retry N`',
            'The stub reads `TODO`',
        ]

        const problems = problemsFor({ tickets: oneTicketEach(criteria) })

        expect(problems).toEqual(quoting(criteria))
        for (const message of messages(problems)) {
            expect(message).toContain(PIN)
        }
    })

    test('screenshots, changesets and an ADR number outside code spans are refused as untestable', () => {
        const criteria = [
            'Attach a screenshot of the panel',
            'The PR has screenshots of the board',
            'A changeset bumps the minor version',
            'The release has two changesets',
            'The choice is recorded as ADR 12',
        ]

        const problems = problemsFor({ tickets: oneTicketEach(criteria) })

        expect(problems).toEqual(quoting(criteria))
        for (const message of messages(problems)) {
            expect(message).toContain(UNTESTABLE)
        }
    })

    test('clean criteria and untestable words inside code spans pass; only the bad ticket is refused', () => {
        const problems = problemsFor({
            tickets: [
                ticketIssue({
                    number: 11,
                    criteria: [
                        'It works',
                        'Max retries is 3',
                        'The board reads XML from Node',
                        'Writes to `/etc/hosts` are denied',
                    ],
                }),
                ticketIssue({
                    number: 12,
                    criteria: [
                        'The `changeset` command writes one file',
                        'Files land in `screenshots/`',
                        'The `changesets` folder is read',
                        'The docs link `ADR 12`',
                    ],
                }),
                ticketIssue({
                    number: 13,
                    criteria: ['Lists the tools, e.g. git'],
                }),
            ],
        })

        expect(problems).toEqual([
            {
                ticket: 13,
                missing: [expect.stringContaining('Lists the tools, e.g. git')],
            },
        ])
    })

    test("criteria about behaviour that doesn't change are refused, once each, quoted, with the fix (#653)", () => {
        const criteria = [
            'The exit code is unchanged',
            'Other commands stay the same',
            'The log format stays the same',
            'The board looks AS TODAY',
            'Retries work as before',
            'The help text is Unchanged and stays the same as before',
        ]

        const problems = problemsFor({ tickets: oneTicketEach(criteria) })

        expect(problems).toEqual(quoting(criteria))
        for (const message of messages(problems)) {
            expect(message).toContain(UNCHANGED)
        }
        expect(messages(problems)[0]).toBe(
            `Acceptance criterion AC1 of #11 ${UNCHANGED}. It reads: \`The exit code is unchanged\``
        )
    })

    test('the unchanged phrases inside code spans or inside other words pass (#653)', () => {
        const problems = problemsFor({
            tickets: [
                ticketIssue({
                    number: 11,
                    criteria: [
                        'The flag `--unchanged` lists files',
                        'Prints `stays the same` when idle',
                        'The `as before` column is shown',
                        'Counts unchangedness in the report',
                    ],
                }),
            ],
        })

        expect(problems).toEqual([])
    })

    test('HTML and SVG tags, PascalCase components, and generic types inside code spans pass (#872)', () => {
        const problems = problemsFor({
            tickets: [
                ticketIssue({
                    number: 11,
                    criteria: [
                        'Renders a `<dialog>` element',
                        'Renders a `<select>` and `<fieldset>` inside the form',
                        'Uses `<input type="range">` for the slider',
                        'Shows a `<details>` block and a `<progress>` bar',
                        'Accepts files via `<input type="file">`',
                        'Wraps the chart in `<figure>` with a `<rect>` and `<rect />`',
                        'Closes the modal with `</dialog>`',
                        'Supports HTML and JSX attributes like `<button disabled aria-label="Close" data-testid="ok">`, `<use xlink:href="#id" />`, and `<div style={{ gap: \'4px\' }}>`',
                    ],
                }),
                ticketIssue({
                    number: 12,
                    criteria: [
                        'Wraps fields in `<Form>` and `</Form>`',
                        'Loops items with `<For>` and `<For each={items()}>`',
                        'Submits through `<Form onSubmit={handleSubmit} />`',
                        'Supports compound and nested components `<Dialog.Root open>`, `<SVGIcon />`, and `<Form fallback={<Dialog />}>`',
                    ],
                }),
                ticketIssue({
                    number: 13,
                    criteria: [
                        'Returns `Result<T, E | Unexpected>` on error',
                        'Stores entries in `Map<string, number>`',
                        'Returns `Effect.Effect<A, E, R>` and `Promise<Result<T, E>>`',
                    ],
                }),
            ],
        })

        expect(problems).toEqual([])
    })

    test('real placeholders, ALL-CAPS names, and non-tag expressions inside code spans are still refused (#872)', () => {
        const criteria = [
            'Shows <name> in the heading',
            'Shows <list> of items',
            'Shows <entry> in the table',
            'Retries <n> times',
            'Commits with `fix: round <n>`',
            'Appends to `cspHosts.<list>`',
            'Prints `<name>` on start',
            'Reads `<list>` from config',
            'Writes `<entry>` to the log',
            'Uses `<n>` workers',
            'Matches `<ID>` in the header',
            'Replaces `<TEXT>` in the template',
            'Reads `<input-file>` from disk',
            'Accepts `<title: string>` as a prop',
            'Matches `<a/b>` in the route',
            'Displays `<a -> b>` in the graph',
            'Displays `<a | b>` in the union',
            'Displays `<a, b>` in the tuple',
            'Fetches `users/<id>` over HTTP',
            'Formats `123<n>` as a key',
        ]

        const problems = problemsFor({ tickets: oneTicketEach(criteria) })

        expect(problems).toEqual(quoting(criteria))
        for (const message of messages(problems)) {
            expect(message).toContain(PIN)
        }
    })

    test('HTML tags, PascalCase components, and generic types outside code spans are still refused (#872)', () => {
        const criteria = [
            'Renders a <dialog> element',
            'Wraps fields in <Form>',
            'Returns Result<T, E | Unexpected> on failure',
        ]

        const problems = problemsFor({ tickets: oneTicketEach(criteria) })

        expect(problems).toEqual(quoting(criteria))
        for (const message of messages(problems)) {
            expect(message).toContain(PIN)
        }
    })

    test('placeholders mixed with allowed tags or generics in the same code span are refused (#872)', () => {
        const criteria = [
            'Renders `<dialog><name></dialog>`',
            'Renders `<input placeholder="<text>">`',
            'Renders `<dialog title="<title>">`',
            'Renders `<Form onSubmit={() => submit()} title="<text>">`',
            'Returns `Result<T, <entry>>`',
        ]

        const problems = problemsFor({ tickets: oneTicketEach(criteria) })

        expect(problems).toEqual(quoting(criteria))
        for (const message of messages(problems)) {
            expect(message).toContain(PIN)
        }
        const reported = messages(problems)
        expect(reported[0]).toContain('(`<name>`)')
        expect(reported[1]).toContain('(`<text>`)')
        expect(reported[2]).toContain('(`<title>`)')
        expect(reported[3]).toContain('(`<text>`)')
        expect(reported[4]).toContain('(`<entry>`)')
    })
})

describe('the glossary on intake', () => {
    test('the Intake entry says it checks acceptance criteria for placeholders and untestable asks', async () => {
        const root = join(import.meta.dir, '../../../..')
        const glossary = await Bun.file(join(root, 'GLOSSARY.md')).text()
        const entry = (
            glossary.match(/^\*\*Intake\*\*:\n(.+)$/m)?.[1] ?? ''
        ).toLowerCase()

        expect(entry).toContain('acceptance criteria')
        expect(entry).toContain('placeholders')
        expect(entry).toContain('untestable')
        expect(entry).toContain("behaviour that doesn't change")
    })
})
