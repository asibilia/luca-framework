/**
 * Shared steps for the changesets tests (#507, #545): a run branch with a
 * changesets config or without one, and the prompts the decision step gives
 * each agent, reviewer and lens at a point in a run.
 */
import { decideSteps, type EngineAction } from './decide'

import type { JournalEntry } from '../journal/journal-record'
import {
    intakePassed,
    practiceTicket,
    RUN_BRANCH,
    RUN_BRANCH_PATH,
    runBranchCreated,
    testsWritten,
    ticketBuilt,
    withInstalls,
} from '../testing/build-fixtures'
import {
    finalReviewFixing,
    finalReviewStarted,
    lensFinding,
    lensRound,
} from '../testing/final-review-fixtures'
import { recordsFrom } from '../testing/intake-fixtures'

export const TICKET = practiceTicket({ number: 11 })

/** The run branch of a repo with a changesets config, or without one. */
export const branchCreated = ({
    changesets,
}: {
    changesets: boolean
}): JournalEntry =>
    changesets
        ? {
              kind: 'run_branch_created',
              ticket: null,
              role: null,
              content: {
                  branch: RUN_BRANCH,
                  path: RUN_BRANCH_PATH,
                  base_sha: 'b0',
                  changesets: true,
              },
          }
        : runBranchCreated()

/** Every step the decision step can take now, after these entries. */
export const stepsAfter = (entries: JournalEntry[]): EngineAction[] =>
    decideSteps({
        records: recordsFrom({
            entries: [
                ...intakePassed({ tickets: [TICKET] }),
                ...withInstalls({ entries }),
            ],
        }),
    })

/** The prompt of the one agent launch (a ticket's or a final fixer's) now. */
export const launchPrompt = (entries: JournalEntry[]): string => {
    const steps = stepsAfter(entries)
    const step = steps.find(
        (each) =>
            each.type === 'launch_agent' || each.type === 'launch_final_fixer'
    )
    if (step?.type !== 'launch_agent' && step?.type !== 'launch_final_fixer') {
        throw new Error(steps.map(({ type }) => type).join(', '))
    }
    return step.prompt
}

export const rulesLensPrompt = (entries: JournalEntry[]): string => {
    const steps = stepsAfter(entries)
    const step = steps.find(
        (each) => each.type === 'launch_lens' && each.lens === 'rules'
    )
    if (step?.type !== 'launch_lens') throw new Error('no rules lens')
    return step.prompt
}

/** A prompt's sentences and lines, one each. */
export const sentences = (prompt: string): string[] =>
    prompt.split(/\n|(?<=[.!?])\s+/)

/** Some sentence says the engine adds the run's changeset at PR time. */
export const saysEngineAddsChangeset = (prompt: string): boolean =>
    sentences(prompt).some(
        (sentence) =>
            /\bengine\b/i.test(sentence) &&
            /\b(adds|writes|commits)\b/i.test(sentence) &&
            /\bchangeset\b/i.test(sentence) &&
            /\b(PR|pull request)\b/i.test(sentence)
    )

/** Ticket #11 up to its test-writer's launch. */
export const toTestWriter = ({ changesets }: { changesets: boolean }) => [
    branchCreated({ changesets }),
    ...ticketBuilt({ ticket: 11 }).slice(0, 2),
]

/** Ticket #11 up to its implementer's launch. */
export const toImplementer = ({ changesets }: { changesets: boolean }) => [
    branchCreated({ changesets }),
    ...ticketBuilt({ ticket: 11 }).slice(0, 6),
]

/** Ticket #11 pushed, then a final review round with a test and a code finding. */
export const toFinalFix = ({ changesets }: { changesets: boolean }) => [
    branchCreated({ changesets }),
    ...ticketBuilt({ ticket: 11 }),
    ...lensRound({
        round: 1,
        findings: {
            security: [lensFinding({ id: 'S1', title: 'Sum trusts input' })],
            architecture: [
                lensFinding({
                    id: 'A1',
                    kind: 'test',
                    title: 'Tests reach into helpers',
                    file: 'src/sum.test.ts',
                }),
            ],
        },
    }),
    finalReviewFixing({ round: 1 }),
]

/** The final review's test-writer fixer answered its one finding. */
export const testWriterFixed = (): JournalEntry =>
    testsWritten({
        ticket: null,
        finding_responses: [
            { finding_id: 'architecture-A1', response: 'fixed', reason: '' },
        ],
    })

/** The final review's first round, its lenses about to launch. */
export const toLenses = ({ changesets }: { changesets: boolean }) => [
    branchCreated({ changesets }),
    ...ticketBuilt({ ticket: 11 }),
    finalReviewStarted({ round: 1 }),
]
