import {
    mkdirSync,
    mkdtempSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import {
    PACKAGE_DIR,
    PLUGIN_ENTRY,
    expectedLines,
    runOxlint,
    type Diagnostic,
} from '../testing/oxlint-run.ts'

/**
 * The app components layer (`src/components/<name>.component.tsx`): the
 * plugin's rules over small app trees written to a temp folder. Each line
 * ending in `// expect` must report once for the rule under test, and no
 * other line may report it.
 */
type Files = Readonly<Record<string, string>>

const PRESET =
    './node_modules/@alecsibilia/oxlint-plugin-ui-kit/recommended.json'
const HTML_PRAGMA = '/** @jsxImportSource @alecsibilia/ui-kit/ui/html */'
const HTML_ONLY_MESSAGE =
    'Plain HTML and SVG tags are allowed only in src/components/. Use a kit part, or move this into an app component.'
const ALT_TEXT = 'jsx-a11y(alt-text) src/components/gear-art.component.tsx'

const writeApp = ({ dir, files }: { dir: string; files: Files }) => {
    for (const [rel, text] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, rel)), { recursive: true })
        writeFileSync(join(dir, rel), text)
    }
}

/** Lints `files` with only `rules` on (the plugin loaded by path). */
const lintWithRules = ({
    files,
    rules,
}: {
    files: Files
    rules: Record<string, unknown>
}): Diagnostic[] => {
    const dir = mkdtempSync(join(tmpdir(), 'ui-kit-app-components-'))
    try {
        writeApp({ dir, files })
        const config = join(dir, 'oxlintrc.json')
        const jsPlugins = [{ name: 'ui-kit', specifier: PLUGIN_ENTRY }]
        const off = { correctness: 'off' }
        const body = { plugins: [], categories: off, jsPlugins, rules }
        writeFileSync(config, JSON.stringify(body))
        return runOxlint({ config, cwd: dir }).diagnostics
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
}

/** Lints `files` in an app whose `.oxlintrc.json` extends the preset. */
const lintWithPreset = ({
    files,
    features,
}: {
    files: Files
    features: readonly string[]
}): Diagnostic[] => {
    const dir = mkdtempSync(join(tmpdir(), 'ui-kit-app-components-preset-'))
    try {
        const scope = join(dir, 'node_modules', '@alecsibilia')
        mkdirSync(scope, { recursive: true })
        symlinkSync(PACKAGE_DIR, join(scope, 'oxlint-plugin-ui-kit'))
        const settings = { 'ui-kit': { features } }
        const config = JSON.stringify({ extends: [PRESET], settings })
        writeApp({ dir, files: { ...files, '.oxlintrc.json': config } })
        const configPath = join(dir, '.oxlintrc.json')
        return runOxlint({ config: configPath, cwd: dir }).diagnostics
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
}

/** `file:line` once per expected report, from the `// expect` markers. */
const marked = (files: Files): string[] =>
    Object.entries(files)
        .flatMap(([file, text]) =>
            [...expectedLines(text).entries()].flatMap(([line, count]) =>
                Array.from({ length: count }, () => `${file}:${line}`)
            )
        )
        .sort()

/** `file:line` of each report of `rule`. */
const reported = (diagnostics: Diagnostic[], rule: string): string[] =>
    diagnostics
        .filter((d) => d.code === `ui-kit(${rule})`)
        .map((d) => `${d.filename}:${d.line}`)
        .sort()

const SLOT_IMPORT =
    "import { GearSlot } from '../components/gear-slot.component.tsx'"

/** A file importing an app component, marked `// expect` when banned. */
const importsSlot = (expected: boolean): string =>
    `${SLOT_IMPORT}${expected ? ' // expect' : ''}\nexport const s = GearSlot\n`

describe('layer-placement: src/components/', () => {
    it('accepts `<name>.component.tsx` and rejects other names in the folder', () => {
        const component = 'export const GearSlot = () => null\n'
        const diagnostics = lintWithRules({
            files: {
                'src/components/gear-slot.component.tsx': component,
                'src/components/gear-slot.tsx': component,
                'src/components/gear_slot.component.tsx': component,
                'src/components/gear-slot.component.ts': component,
            },
            rules: { 'ui-kit/layer-placement': 'error' },
        })
        const misplaced = diagnostics
            .filter((d) => d.code === 'ui-kit(layer-placement)')
            .map((d) => d.filename)
            .sort()
        expect(misplaced).toEqual([
            'src/components/gear-slot.component.ts',
            'src/components/gear-slot.tsx',
            'src/components/gear_slot.component.tsx',
        ])
    })
})

describe('layer-imports: the components/ row', () => {
    it('lets an app component import lib, type-only schemas, components, /ui, /logic, and For and Match from /view, and nothing else', () => {
        const files: Files = {
            'src/components/gear-slot.component.tsx': [
                "import { formatStat } from '../lib/format.ts'",
                "import type { Gear } from '../schemas/gear.schema.ts'",
                "import { GearIcon } from './gear-icon.component.tsx'",
                "import { Stack } from '@alecsibilia/ui-kit/ui'",
                "import { ok } from '@alecsibilia/ui-kit/logic'",
                "import { For, Match } from '@alecsibilia/ui-kit/view'",
                "import { Show } from '@alecsibilia/ui-kit/view' // expect",
                "import { Island } from '@alecsibilia/ui-kit/view' // expect",
                "import { gearSchema } from '../schemas/gear.schema.ts' // expect",
                "import { planner } from '../models/planner.model.ts' // expect",
                "import { cmds } from '../commands/planner.commands.ts' // expect",
                "import { reads } from '../queries/planner.queries.ts' // expect",
                "import { writes } from '../mutations/planner.mutations.ts' // expect",
                "import { draft } from '../page-models/planner.page-model.ts' // expect",
                "import { load } from '../server/functions/planner.server.ts' // expect",
                'export const all = [formatStat, GearIcon, Stack, ok, For, Match]',
                'export const banned = [Show, Island, gearSchema, planner, cmds]',
                'export const data = [reads, writes, draft, load]',
                'export type G = Gear',
                '',
            ].join('\n'),
        }
        const diagnostics = lintWithRules({
            files,
            rules: { 'ui-kit/layer-imports': 'error' },
        })
        expect(reported(diagnostics, 'layer-imports')).toEqual(marked(files))
    })

    it('lets only views, islands and pages import components/', () => {
        const files: Files = {
            'src/views/gear-panel.tsx': importsSlot(false),
            'src/islands/gear-island.tsx': importsSlot(false),
            'src/pages/gear-page.tsx': importsSlot(false),
            'src/lib/gear.ts': importsSlot(true),
            'src/models/gear.model.ts': importsSlot(true),
            'src/commands/gear.commands.ts': importsSlot(true),
            'src/page-models/gear.page-model.ts': importsSlot(true),
            'src/queries/gear.queries.ts': importsSlot(true),
        }
        const diagnostics = lintWithRules({
            files,
            rules: { 'ui-kit/layer-imports': 'error' },
        })
        expect(reported(diagnostics, 'layer-imports')).toEqual(marked(files))
    })
})

describe('html-jsx-only-in-components', () => {
    it('reports the /ui/html pragma or an import of /ui/html outside src/components/, with the rule message', () => {
        const files: Files = {
            'src/components/gear-slot.component.tsx': [
                HTML_PRAGMA,
                "import type { JSX } from '@alecsibilia/ui-kit/ui/html'",
                'export const GearSlot = (): JSX.Element => <span>slot</span>',
                '',
            ].join('\n'),
            'src/views/gear-panel.tsx': [
                `${HTML_PRAGMA} // expect`,
                'export const GearPanel = () => <span>panel</span>',
                '',
            ].join('\n'),
            'src/islands/gear-island.tsx': [
                "import type { JSX } from '@alecsibilia/ui-kit/ui/html' // expect",
                'export type E = JSX.Element',
                '',
            ].join('\n'),
            'src/pages/gear-page.tsx': [
                "import { jsx } from '@alecsibilia/ui-kit/ui/html/jsx-runtime' // expect",
                'export const j = jsx',
                '',
            ].join('\n'),
        }
        const rule = 'html-jsx-only-in-components'
        const diagnostics = lintWithRules({
            files,
            rules: { [`ui-kit/${rule}`]: 'error' },
        })
        expect(reported(diagnostics, rule)).toEqual(marked(files))
        const messages = diagnostics
            .filter((d) => d.code === `ui-kit(${rule})`)
            .map((d) => d.message)
        expect(new Set(messages)).toEqual(new Set([HTML_ONLY_MESSAGE]))
    })
})

describe('no-raw-style-props in app components', () => {
    it('allows `class` in src/components/ only, and still reports `style` there', () => {
        const files: Files = {
            'src/components/gear-slot.component.tsx': [
                HTML_PRAGMA,
                'export const GearSlot = () => (',
                '    <div',
                '        class="gear-slot"',
                '        style="color: red" // expect',
                '    >',
                '        slot',
                '    </div>',
                ')',
                '',
            ].join('\n'),
            'src/views/gear-panel.tsx': [
                "import { Stack } from '@alecsibilia/ui-kit/ui'",
                'export const GearPanel = () => (',
                '    <Stack',
                '        class="gear-panel" // expect',
                '    >',
                '        panel',
                '    </Stack>',
                ')',
                '',
            ].join('\n'),
        }
        const diagnostics = lintWithRules({
            files,
            rules: { 'ui-kit/no-raw-style-props': 'error' },
        })
        expect(reported(diagnostics, 'no-raw-style-props')).toEqual(
            marked(files)
        )
    })
})

describe('the preset on app components', () => {
    it('reports nothing on a well-formed app component outside the registered features (feature-name skips components/)', () => {
        const diagnostics = lintWithPreset({
            features: ['planner'],
            files: {
                'src/components/gear-slot.component.tsx': [
                    HTML_PRAGMA,
                    'export const GearSlot = (props: { label: string }) => (',
                    '    <span class="gear-slot">{props.label}</span>',
                    ')',
                    '',
                ].join('\n'),
                'src/views/gear-panel.tsx': 'export const gearPanel = 1\n',
            },
        })
        const found = diagnostics
            .filter((d) => d.code.startsWith('ui-kit('))
            .map((d) => `${d.code} ${d.filename}`)
            .sort()
        expect(found).toEqual(['ui-kit(feature-name) src/views/gear-panel.tsx'])
    })

    it('turns on the JSX accessibility rules for src/components/ only', () => {
        const art = [
            'export const GearArt = (props: { src: string }) => (',
            '    <img src={props.src} />',
            ')',
            '',
        ].join('\n')
        const component = `${HTML_PRAGMA}\n${art}`
        const diagnostics = lintWithPreset({
            features: ['gear'],
            files: {
                'src/components/gear-art.component.tsx': component,
                'src/lib/gear-art.tsx': art,
            },
        })
        const a11y = diagnostics
            .filter((d) => d.code.includes('jsx-a11y('))
            .map((d) => `${d.code} ${d.filename}`)
        const altText = a11y.filter((entry) => entry.endsWith(ALT_TEXT))
        expect(altText).toHaveLength(1)
        const outside = a11y.filter((entry) => !entry.includes('components/'))
        expect(outside).toEqual([])
    })
})
