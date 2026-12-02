import { describe, expect, test } from 'bun:test'

import {
    findSignals,
    jobSignals,
    onlyConfigChanged,
    runHistory,
    SETUP_FAMILIES,
    touchesChange,
    TRANSIENT_FAMILIES,
} from './failure-signals'

/**
 * The plain-code signals of `luca ci-triage` (#814). The log lines are
 * excerpts of real failed CI logs, as `trimLog` leaves them.
 */

const families = (text: string, of: Record<string, RegExp[]>) =>
    findSignals({ text, families: of }).map(({ family }) => family)

describe('touchesChange', () => {
    test('a flaky test far from a config-only change: no', () => {
        const out = touchesChange({
            changed_files: ['.luca/config.json'],
            texts: [
                'refreshSetTrending: chain and backfill > backfill: one run over an empty table populates it',
                'packages/backend/convex/rankings/__tests__/set-trending.test.ts:745',
                '      at <anonymous> (/home/runner/work/joes-book--next/joes-book--next/packages/backend/convex/rankings/__tests__/set-trending.test.ts:745:31)',
            ],
        })
        expect(out).toEqual({ value: 'no', matched: [] })
    })

    test('a lint failure naming a changed doc: yes, by file', () => {
        const out = touchesChange({
            changed_files: [
                'packages/engine/docs/modules-other.md',
                '.changeset/x.md',
            ],
            texts: [
                '  packages/engine/docs/modules-other.md: 5,008 tokens (limit 5,000)',
            ],
        })
        expect(out.value).toBe('yes')
        expect(out.matched).toEqual([
            'file: packages/engine/docs/modules-other.md',
        ])
    })

    test('a failure in the same package as a change: yes, by package', () => {
        const out = touchesChange({
            changed_files: ['packages/engine/src/cli/luca.ts'],
            texts: ['(fail) x [packages/engine/src/core/run.test.ts:12]'],
        })
        expect(out.matched).toEqual(['package: packages/engine'])
    })

    test('a common file name or a broad folder does not count', () => {
        const out = touchesChange({
            changed_files: ['package.json', 'src/a.ts'],
            texts: ['error in other/package.json and src/b.ts'],
        })
        expect(out.value).toBe('no')
    })

    test('no changed files, or no repo path in the text: unknown', () => {
        expect(
            touchesChange({ changed_files: [], texts: ['src/a.test.ts'] }).value
        ).toBe('unknown')
        expect(
            touchesChange({
                changed_files: ['src/a.ts'],
                texts: ['##[error]HttpError: other side closed', null],
            }).value
        ).toBe('unknown')
    })

    test('paths under node_modules or the runner are not the repo', () => {
        const out = touchesChange({
            changed_files: ['README.md'],
            texts: [
                'at /home/runner/work/x/x/node_modules/@changesets/get-github-info/dist/changesets-get-github-info.cjs.js:188:11',
            ],
        })
        expect(out.value).toBe('unknown')
    })
})

describe('onlyConfigChanged', () => {
    test('config, docs and dotfiles only: true', () => {
        expect(
            onlyConfigChanged({
                changed_files: [
                    '.luca/config.json',
                    '.github/workflows/ci.yml',
                    'docs/a.md',
                    '.bun-version',
                    'Cargo.toml',
                ],
            })
        ).toBe(true)
    })

    test('any code file: false; no files: null', () => {
        expect(onlyConfigChanged({ changed_files: ['a.md', 'src/a.ts'] })).toBe(
            false
        )
        expect(onlyConfigChanged({ changed_files: [] })).toBeNull()
    })
})

describe('setup signals', () => {
    test('a runner Bun that does not match .bun-version', () => {
        expect(
            families(
                "want=$(tr -d '[:space:]' < .bun-version)\n❌ Bun on this runner is 1.3.14, .bun-version wants 1.4.3.",
                SETUP_FAMILIES
            )
        ).toEqual(['version_mismatch'])
        expect(
            findSignals({
                text: '##[error]Bun is 1.3.14 on this runner, but .bun-version wants 1.4.3. Fix Bun on the Mac by hand.',
                families: SETUP_FAMILIES,
            })
        ).toEqual([
            {
                family: 'version_mismatch',
                line: '##[error]Bun is 1.3.14 on this runner, but .bun-version wants 1.4.3. Fix Bun on the Mac by hand.',
            },
        ])
    })

    test('a missing secret or env var', () => {
        expect(
            families(
                '##[error]At least one of p12-filepath or p12-file-base64 must be provided',
                SETUP_FAMILIES
            )
        ).toEqual(['missing_secret'])
        expect(
            families(
                "Release failed: the app can't be signed: set ANDROID_SIGNING_KEYSTORE, ANDROID_SIGNING_KEY_ALIAS in the main checkout's .env.local",
                SETUP_FAMILIES
            )
        ).toEqual(['missing_secret'])
    })

    test('a repo setting that forbids the action', () => {
        expect(
            families(
                '##[error]HttpError: GitHub Actions is not permitted to create or approve pull requests. - https://docs.github.com/rest/pulls/pulls#create-a-pull-request',
                SETUP_FAMILIES
            )
        ).toEqual(['permission'])
        expect(
            families(
                'Error: Resource not accessible by integration',
                SETUP_FAMILIES
            )
        ).toEqual(['permission'])
    })

    test('a missing tool', () => {
        expect(
            families(
                '/bin/bash: line 1: wrangler: command not found',
                SETUP_FAMILIES
            )
        ).toEqual(['missing_tool'])
    })

    test('a changeset missing its own token is not a missing secret', () => {
        expect(
            families(
                'echo "❌ Changeset(s) missing a valid db-reset token:$MISSING"',
                SETUP_FAMILIES
            )
        ).toEqual([])
    })
})

describe('transient signals', () => {
    test('network, registry and GitHub API blips', () => {
        const text = [
            'error: Cloudflare PUT /accounts/***/access/apps/b57e1a96: HTTP 504',
            '##[error]HttpError: other side closed',
            ' - Failed to save packument. A common cause is if you try to publish a new package before the previous package has been fully processed.',
            '🦋  error     "message": "Something went wrong while executing your query on 2026-04-27T16:25:04Z."',
        ].join('\n')
        expect(families(text, TRANSIENT_FAMILIES)).toEqual([
            'http_5xx',
            'connection',
            'github_api',
            'registry',
        ])
    })

    test('a test timeout and an error between tests', () => {
        const text = [
            '(fail) one ticket, end to end, with scripted agents > a test that still passes after 3 fix rounds leaves the ticket stuck [60003.81ms]',
            '  ^ this test timed out after 60000ms.',
            '# Unhandled error between tests',
        ].join('\n')
        expect(families(text, TRANSIENT_FAMILIES)).toEqual([
            'test_timeout',
            'between_tests',
        ])
    })

    test("an app's own JSON log lines are skipped", () => {
        expect(
            families(
                '{"timestamp":"2026-11-12T21:43:11.337Z","level":"error","message":"Failed to persist","error":"connect ETIMEDOUT: 1.2.3.4"}',
                TRANSIENT_FAMILIES
            )
        ).toEqual([])
    })

    test('a real assertion failure has none', () => {
        expect(
            families(
                'error: expect(received).toMatchObject(expected)\n-   "inserted": 3,\n+   "inserted": 0,',
                TRANSIENT_FAMILIES
            )
        ).toEqual([])
    })
})

describe('runHistory', () => {
    const history = [
        'Last 10 runs of this workflow on main, before this run:',
        '2026-11-12T20:00:00Z\tabcd1234\tpush\tmain\tattempt 1\tsuccess',
        '2026-11-12T19:00:00Z\tabcd1233\tpush\tmain\tattempt 1\tfailure',
        '2026-11-12T18:00:00Z\tabcd1232\tpush\tmain\tattempt 1\tcancelled',
    ].join('\n')

    test('counts base-branch runs and lists attempts up to the case', () => {
        const out = runHistory({
            test_history: history,
            run_attempts:
                'Attempts of run 1 up to attempt 1:\nattempt 1\tfailure\t2026-11-12T21:00:00Z\n',
            attempt: 1,
        })
        expect(out).toEqual({
            base_passed_recently: 'yes',
            base_runs: { passed: 1, failed: 1, other: 1 },
            base_fell_back_to_any_branch: false,
            attempts: [{ attempt: 1, conclusion: 'failure' }],
            later_attempt_passed: 'unknown',
        })
    })

    test('a later attempt that passed, when one is listed', () => {
        const out = runHistory({
            test_history:
                'No runs of this workflow on main, before this run. Last 10 on any branch:\n',
            run_attempts: 'attempt 1\tfailure\tx\nattempt 2\tsuccess\ty',
            attempt: 1,
        })
        expect(out.later_attempt_passed).toBe('yes')
        expect(out.base_passed_recently).toBe('unknown')
        expect(out.base_fell_back_to_any_branch).toBe(true)
    })
})

describe('jobSignals', () => {
    test("reads Clairic's facts and the log together", () => {
        const out = jobSignals({
            log: '(fail) a > b [1ms]\n##[error]Process completed with exit code 1.',
            facts: {
                failing_test: 'a > b',
                file_line: 'src/feature/a.test.ts:3',
                error_message: 'expected 1',
                summary: 'ignored',
            },
            changed_files: ['src/feature/a.ts'],
        })
        expect(out.touches_change).toEqual({
            value: 'yes',
            matched: ['dir: src/feature'],
        })
        expect(out.setup_signals).toEqual([])
        expect(out.transient_signals).toEqual([])
    })
})
