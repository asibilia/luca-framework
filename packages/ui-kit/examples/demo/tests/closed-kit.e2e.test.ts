import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createQueryRegistry, ok } from '@alecsibilia/ui-kit/logic'
import { describe, expect, it } from 'bun:test'

function walkSourceFiles(dir: string): string[] {
    const out: string[] = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) {
            out.push(...walkSourceFiles(full))
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
            out.push(full)
        }
    }
    return out
}

function runNegativeTypeProbe(
    probeName: string,
    source: string
): {
    readonly exitCode: number
    readonly output: string
} {
    const appDir = join(import.meta.dir, '..')
    const badFile = join(import.meta.dir, `__${probeName}.tsx`)
    const probeTsconfig = join(appDir, `tsconfig.__${probeName}.json`)

    writeFileSync(badFile, source)
    writeFileSync(
        probeTsconfig,
        JSON.stringify(
            {
                extends: './tsconfig.json',
                include: [`tests/__${probeName}.tsx`, 'src/env.d.ts'],
            },
            null,
            2
        )
    )

    try {
        const proc = Bun.spawnSync(
            ['bunx', '--bun', 'tsc', '-p', probeTsconfig, '--noEmit'],
            {
                cwd: appDir,
                stdout: 'pipe',
                stderr: 'pipe',
            }
        )

        const output =
            new TextDecoder().decode(proc.stdout) +
            new TextDecoder().decode(proc.stderr)

        return { exitCode: proc.exitCode, output }
    } finally {
        rmSync(badFile, { force: true })
        rmSync(probeTsconfig, { force: true })
    }
}

describe('closed-kit, zero-solid-js & query registry boundaries', () => {
    it('rejects raw HTML tags like <div> in the demo via TypeScript', () => {
        const res = runNegativeTypeProbe(
            'closed_kit_div_probe',
            `export function RawHtmlViolation() {\n  return <div>oops</div>;\n}\n`
        )
        expect(res.exitCode).not.toBe(0)
        expect(res.output).toContain(
            "Property 'div' does not exist on type 'JSX.IntrinsicElements'"
        )
    })

    it("enforces zero direct solid-js or @solidjs/web imports across the demo's src/**", () => {
        const srcDir = join(import.meta.dir, '..', 'src')
        // App code only: tests and browser probes beside it drive Solid directly.
        const files = walkSourceFiles(srcDir).filter(
            (file) => !/\.(?:test|probe)\.tsx?$/.test(file)
        )
        const forbiddenRe =
            /from\s+["'](?:solid-js(?:\/[^"']*)?|@solidjs\/web(?:\/[^"']*)?)["']/

        const offenders: string[] = []
        for (const file of files) {
            const content = readFileSync(file, 'utf8')
            if (forbiddenRe.test(content)) {
                offenders.push(file.replace(`${srcDir}/`, ''))
            }
        }

        expect(files.length).toBeGreaterThan(0)
        expect(offenders).toEqual([])
    })

    it('rejects raw functions in <Query query={loadCharacter} ... /> via TypeScript', () => {
        const res = runNegativeTypeProbe(
            'query_raw_fn_probe',
            [
                `import { Query } from "@alecsibilia/ui-kit/view";`,
                `import { Spinner, Text } from "@alecsibilia/ui-kit/ui";`,
                `import { loadCharacter } from "../src/server/functions/planner.server.ts";`,
                `export function RawQueryFunctionViolation() {`,
                `  return (`,
                `    <Query`,
                `      query={loadCharacter}`,
                `      input="voltar-main"`,
                `      pending={<Spinner />}`,
                `      ok={(c) => <Text>{c.name}</Text>}`,
                `    />`,
                `  );`,
                `}`,
            ].join('\n')
        )

        expect(res.exitCode).not.toBe(0)
        // Either message: a plain function or a GET server-function object; both lack the brand.
        expect(res.output).toMatch(/type 'QueryDef</)
    })

    it('rejects omitting a required input in <Query query={plannerQueries.character} /> via TypeScript', () => {
        const res = runNegativeTypeProbe(
            'query_missing_input_probe',
            [
                `import { Query } from "@alecsibilia/ui-kit/view";`,
                `import { Spinner, Text } from "@alecsibilia/ui-kit/ui";`,
                `import { plannerQueries } from "../src/queries/planner.queries.ts";`,
                `export function MissingInputViolation() {`,
                `  return (`,
                `    <Query`,
                `      query={plannerQueries.character}`,
                `      pending={<Spinner />}`,
                `      ok={(c) => <Text>{c.name}</Text>}`,
                `    />`,
                `  );`,
                `}`,
            ].join('\n')
        )

        expect(res.exitCode).not.toBe(0)
        expect(res.output).toContain("Property 'input' is missing")
    })

    it('accepts <Query> with no error prop, and an exhaustive error case object narrowed per tag + Unexpected', () => {
        const res = runNegativeTypeProbe(
            'query_error_cases_ok_probe',
            [
                `import { Query, type QueryError } from "@alecsibilia/ui-kit/view";`,
                `import { Notice, Spinner, Text } from "@alecsibilia/ui-kit/ui";`,
                `import { plannerQueries } from "../src/queries/planner.queries.ts";`,
                `import type { CharacterLoadError } from "../src/schemas/planner.schema.ts";`,
                `const unexpected: QueryError<CharacterLoadError> = { _tag: "Unexpected", message: "x" };`,
                `const missing: QueryError<CharacterLoadError> = { _tag: "CharacterNotFound", character_id: "x", message: "y" };`,
                `void unexpected; void missing;`,
                `export function DefaultErrorQuery() {`,
                `  return (`,
                `    <Query`,
                `      query={plannerQueries.character}`,
                `      input="voltar-main"`,
                `      pending={<Spinner />}`,
                `      ok={(c) => <Text>{c.name}</Text>}`,
                `    />`,
                `  );`,
                `}`,
                `export function CustomErrorQuery() {`,
                `  return (`,
                `    <Query`,
                `      query={plannerQueries.character}`,
                `      input="voltar-main"`,
                `      pending={<Spinner />}`,
                `      ok={(c) => <Text>{c.name}</Text>}`,
                `      error={{`,
                `        CharacterNotFound: (nf) => <Notice tone="danger" title={nf.character_id} description={nf.message} />,`,
                `        ValidationFailed: (v) => <Text>{v.message}</Text>,`,
                `        Unexpected: (u) => <Text>{u.message}</Text>,`,
                `      }}`,
                `    />`,
                `  );`,
                `}`,
            ].join('\n')
        )

        expect(res.output).toBe('')
        expect(res.exitCode).toBe(0)
    })

    it('passes meta to error cases while keeping each case narrowed to its tag (inferred from query)', () => {
        const good = runNegativeTypeProbe(
            'query_error_meta_ok_probe',
            [
                `import { Query } from "@alecsibilia/ui-kit/view";`,
                `import { Button, Spinner, Text } from "@alecsibilia/ui-kit/ui";`,
                `import { plannerQueries } from "../src/queries/planner.queries.ts";`,
                `export function ErrorMetaQuery() {`,
                `  return (`,
                `    <Query`,
                `      query={plannerQueries.simStats}`,
                `      input={{ simulate_overload: true }}`,
                `      pending={<Spinner />}`,
                `      ok={(s) => <Text>{s.run_number}</Text>}`,
                `      error={{`,
                `        SimOverloaded: (o, meta) => <Button disabled={meta.isPending()}>{o.retry_after_sec}</Button>,`,
                `        ValidationFailed: (v) => <Text>{v.message}</Text>,`,
                `        Unexpected: (u, meta) => <Button disabled={meta.isPending()}>{u.message}</Button>,`,
                `      }}`,
                `    />`,
                `  );`,
                `}`,
            ].join('\n')
        )
        expect(good.output).toBe('')
        expect(good.exitCode).toBe(0)

        const bad = runNegativeTypeProbe(
            'query_error_meta_bad_probe',
            [
                `import { Query } from "@alecsibilia/ui-kit/view";`,
                `import { Spinner, Text } from "@alecsibilia/ui-kit/ui";`,
                `import { plannerQueries } from "../src/queries/planner.queries.ts";`,
                `export function ErrorMetaWrongField() {`,
                `  return (`,
                `    <Query`,
                `      query={plannerQueries.simStats}`,
                `      input={{ simulate_overload: true }}`,
                `      pending={<Spinner />}`,
                `      ok={(s) => <Text>{s.run_number}</Text>}`,
                `      error={{`,
                `        SimOverloaded: (o, meta) => <Text>{o.plan_id}{meta.isPending()}</Text>,`,
                `        ValidationFailed: (v) => <Text>{v.message}</Text>,`,
                `        Unexpected: (u) => <Text>{u.message}</Text>,`,
                `      }}`,
                `    />`,
                `  );`,
                `}`,
            ].join('\n')
        )
        expect(bad.exitCode).not.toBe(0)
        expect(bad.output).toContain("Property 'plan_id' does not exist")
    })

    it('rejects the removed function-form error={(e, { retry }) => ...} prop via TypeScript', () => {
        const res = runNegativeTypeProbe(
            'query_error_fn_probe',
            [
                `import { matchTag, Query } from "@alecsibilia/ui-kit/view";`,
                `import { Button, Spinner, Text } from "@alecsibilia/ui-kit/ui";`,
                `import { plannerQueries } from "../src/queries/planner.queries.ts";`,
                `export function FunctionErrorViolation() {`,
                `  return (`,
                `    <Query`,
                `      query={plannerQueries.character}`,
                `      input="voltar-main"`,
                `      pending={<Spinner />}`,
                `      ok={(c) => <Text>{c.name}</Text>}`,
                `      error={(e: any, ctx: any) => matchTag(e, {`,
                `        CharacterNotFound: (nf: any) => <Text>{nf.message}</Text>,`,
                `        Unexpected: () => <Button onClick={ctx.retry}>retry</Button>,`,
                `      })}`,
                `    />`,
                `  );`,
                `}`,
            ].join('\n')
        )

        expect(res.exitCode).not.toBe(0)
        expect(res.output).toContain(
            "is not assignable to type 'QueryErrorCases"
        )
    })

    it('makes Unexpected part of the error union: an error case object without it fails tsc', () => {
        const res = runNegativeTypeProbe(
            'query_error_missing_unexpected_probe',
            [
                `import { Query } from "@alecsibilia/ui-kit/view";`,
                `import { Spinner, Text } from "@alecsibilia/ui-kit/ui";`,
                `import { plannerQueries } from "../src/queries/planner.queries.ts";`,
                `export function MissingUnexpectedViolation() {`,
                `  return (`,
                `    <Query`,
                `      query={plannerQueries.character}`,
                `      input="voltar-main"`,
                `      pending={<Spinner />}`,
                `      ok={(c) => <Text>{c.name}</Text>}`,
                `      error={{ CharacterNotFound: (nf) => <Text>{nf.message}</Text>, ValidationFailed: (v) => <Text>{v.message}</Text> }}`,
                `    />`,
                `  );`,
                `}`,
            ].join('\n')
        )

        expect(res.exitCode).not.toBe(0)
        expect(res.output).toContain("Property 'Unexpected' is missing")
    })

    it('rejects the old PlanNotFound tag on the character query (it now fails with CharacterNotFound)', () => {
        const res = runNegativeTypeProbe(
            'query_character_plan_not_found_probe',
            [
                `import { Query } from "@alecsibilia/ui-kit/view";`,
                `import { Spinner, Text } from "@alecsibilia/ui-kit/ui";`,
                `import { plannerQueries } from "../src/queries/planner.queries.ts";`,
                `export function WrongCharacterTagViolation() {`,
                `  return (`,
                `    <Query`,
                `      query={plannerQueries.character}`,
                `      input="voltar-main"`,
                `      pending={<Spinner />}`,
                `      ok={(c) => <Text>{c.name}</Text>}`,
                `      error={{`,
                `        PlanNotFound: (x: { message: string }) => <Text>{x.message}</Text>,`,
                `        ValidationFailed: (v) => <Text>{v.message}</Text>,`,
                `        Unexpected: (u) => <Text>{u.message}</Text>,`,
                `      }}`,
                `    />`,
                `  );`,
                `}`,
            ].join('\n')
        )

        expect(res.exitCode).not.toBe(0)
        // Either the unknown PlanNotFound key or the missing CharacterNotFound case is reported.
        expect(res.output).toMatch(/PlanNotFound|CharacterNotFound/)
    })

    it('<Match> is exhaustive over _tag: a missing case fails tsc, and each handler is narrowed', () => {
        const ok = runNegativeTypeProbe(
            'match_ok_probe',
            [
                `import { Match } from "@alecsibilia/ui-kit/view";`,
                `import { Text } from "@alecsibilia/ui-kit/ui";`,
                `type S = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string };`,
                `export function Ok(props: { readonly s: S }) {`,
                `  return <Match on={props.s}>{{ A: (x) => <Text>{x.a}</Text>, B: (x) => <Text>{x.b}</Text> }}</Match>;`,
                `}`,
            ].join('\n')
        )
        expect(ok.output).toBe('')
        expect(ok.exitCode).toBe(0)

        const missing = runNegativeTypeProbe(
            'match_missing_case_probe',
            [
                `import { Match } from "@alecsibilia/ui-kit/view";`,
                `import { Text } from "@alecsibilia/ui-kit/ui";`,
                `type S = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string };`,
                `export function Missing(props: { readonly s: S }) {`,
                `  return <Match on={props.s}>{{ A: (x) => <Text>{x.a}</Text> }}</Match>;`,
                `}`,
            ].join('\n')
        )
        expect(missing.exitCode).not.toBe(0)
        expect(missing.output).toContain("Property 'B' is missing")

        const wrongField = runNegativeTypeProbe(
            'match_narrowing_probe',
            [
                `import { Match } from "@alecsibilia/ui-kit/view";`,
                `import { Text } from "@alecsibilia/ui-kit/ui";`,
                `type S = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string };`,
                `export function NotNarrowed(props: { readonly s: S }) {`,
                `  return <Match on={props.s}>{{ A: (x) => <Text>{x.b}</Text>, B: (x) => <Text>{x.b}</Text> }}</Match>;`,
                `}`,
            ].join('\n')
        )
        expect(wrongField.exitCode).not.toBe(0)
        expect(wrongField.output).toContain("Property 'b' does not exist")
    })

    it('createQueryRegistry names entries from keys, stays lazy, and handles 0-arg, optional-arg, and required-arg queries', async () => {
        let calls = 0
        const registry = createQueryRegistry({
            id: 'demo',
            queries: {
                health: async () => {
                    calls += 1
                    return ok({ status: 'ok' })
                },
                feed: async (tick?: number) => {
                    calls += 1
                    return ok({ tick: tick ?? 0 })
                },
                character: async (id: string) => {
                    calls += 1
                    return ok({ id })
                },
            },
        })

        // Creating registry and building keys never calls underlying functions
        expect(calls).toBe(0)
        expect(registry.health.name).toBe('health')
        expect(registry.feed.name).toBe('feed')
        expect(registry.character.name).toBe('character')

        expect(registry.health.id).toBe('demo/health')
        expect(registry.character.id).toBe('demo/character')
        expect(registry.health.inputKey(undefined)).toBe('')
        expect(registry.feed.inputKey(undefined)).toBe('')
        expect(registry.feed.inputKey(5)).toBe('5')
        expect(registry.character.inputKey('voltar-main')).toBe('"voltar-main"')
        expect(calls).toBe(0)

        expect(await registry.health.execute(undefined)).toEqual({
            _tag: 'Ok',
            value: { status: 'ok' },
        })
        expect(await registry.feed.execute(undefined)).toEqual({
            _tag: 'Ok',
            value: { tick: 0 },
        })
        expect(await registry.feed.execute(5)).toEqual({
            _tag: 'Ok',
            value: { tick: 5 },
        })
        expect(await registry.character.execute('voltar-main')).toEqual({
            _tag: 'Ok',
            value: { id: 'voltar-main' },
        })
        expect(calls).toBe(4)
    })
})
