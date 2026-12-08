/**
 * The starter files `ui-kit feature <name> --add` writes, one per layer a
 * minimal interactive feature needs (packages/ui-kit/docs/ui-kit-structure.md):
 *
 * - `models/<name>.model.ts`: the Foldkit shape (Model, Messages, Commands,
 *   `init`, a pure `update`, a selector), and its `story()` test beside it;
 * - `views/<name>-panel.tsx`: dumb JSX over the model's state, with its
 *   view test beside it (`<name>-panel.test.ts`: a `renderHtml` check of
 *   the server markup, and a `runViewProbe` run of its view probe,
 *   `<name>-panel.view.probe.tsx`, which clicks it with `renderView`);
 * - `islands/<name>-island.tsx`: the island that owns the model;
 * - `pages/<name>-page.tsx`: static HTML around the island;
 *
 * plus the island table and route table entries that wire them in. The
 * text is laid out as oxfmt prints it with the kit's options for short and
 * medium names; run the app's formatter after scaffolding a long name.
 */

/** A feature name's forms: `plan-notes`, `PlanNotes`, `planNotes`, `Plan notes`. */
export interface FeatureNames {
    readonly kebab: string
    readonly pascal: string
    readonly camel: string
    readonly title: string
}

/** Feature names are kebab-case: lowercase words of letters and digits, joined by `-`. */
export const FEATURE_NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/

export function featureNames(kebab: string): FeatureNames {
    const words = kebab.split('-')
    const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)
    const pascal = words.map(cap).join('')
    return {
        kebab,
        pascal,
        camel: pascal.charAt(0).toLowerCase() + pascal.slice(1),
        title: cap(words.join(' ')),
    }
}

/** An import as oxfmt prints it: one line when it fits in 80 columns, else one name per line. */
function importOf(names: readonly string[], from: string): string {
    const line = `import { ${names.join(', ')} } from '${from}'`
    return line.length <= 80
        ? line
        : `import {\n${names.map((n) => `    ${n},`).join('\n')}\n} from '${from}'`
}

/** `line` when it fits in 80 columns, else `broken` (how oxfmt breaks it). */
const fit = (line: string, broken: string) =>
    line.length <= 80 ? line : broken

/** A starter file: its path from the app's folder, and its text. */
export interface StarterFile {
    readonly path: string
    readonly content: string
}

function modelFile({ kebab, pascal, title }: FeatureNames): string {
    return `import { matchTag } from '@alecsibilia/ui-kit/logic'

/**
 * The ${kebab} feature's model, Foldkit style: its state (\`${pascal}Model\`),
 * the Messages that change it (\`${pascal}Msg\`), the Commands \`update\`
 * asks the runtime to run (\`${pascal}Command\`), the initial model, and a
 * pure \`update\`. Views read it through selectors and change it only by
 * sending Messages. Tested with \`story()\` beside it.
 *
 * Next steps: name the states this feature really has (no booleans or
 * nullables in a model), give it Commands (side effects go in
 * \`commands/${kebab}.commands.ts\`), and read server data with a
 * \`<Query>\` in the view (it reaches the model only as Messages).
 */
export interface ${pascal}Model {
    readonly count: number
}

export type ${pascal}Msg =
    | { readonly _tag: 'Incremented' }
    | { readonly _tag: 'Decremented' }
    | { readonly _tag: 'Reset' }

/** What \`update\` asks for besides the next model: nothing yet. */
export type ${pascal}Command = never

export const initial${pascal}Model: ${pascal}Model = { count: 0 }

export function update${pascal}(
    model: ${pascal}Model,
    msg: ${pascal}Msg
): readonly [${pascal}Model, readonly ${pascal}Command[]] {
    return matchTag(msg, {
        Incremented: () => [{ count: model.count + 1 }, []],
        Decremented: () => [{ count: Math.max(0, model.count - 1) }, []],
        Reset: () => [initial${pascal}Model, []],
    })
}

/** Selector: the count as the panel shows it. */
export function ${featureNames(kebab).camel}CountLabel(model: ${pascal}Model): string {
    return \`${title}: \${model.count}\`
}
`
}

function modelTestFile({ kebab, pascal, camel, title }: FeatureNames): string {
    return `import { story } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

${importOf([`${camel}CountLabel`, `initial${pascal}Model`, `update${pascal}`], `./${kebab}.model.ts`)}

describe('${kebab}.model', () => {
    it('counts up and down (never below zero) and resets, with no Commands', () => {
        story(update${pascal}, initial${pascal}Model)
            .send({ _tag: 'Incremented' })
            .send({ _tag: 'Incremented' })
${fit(
    `            .expectModel((m) => expect(${camel}CountLabel(m)).toBe('${title}: 2'))`,
    `            .expectModel((m) =>\n                expect(${camel}CountLabel(m)).toBe('${title}: 2')\n            )`
)}
            .expectCommands([])
            .send({ _tag: 'Reset' })
            .send({ _tag: 'Decremented' })
            .expectModel((m) => expect(m).toEqual(initial${pascal}Model))
    })
})
`
}

function viewFile({ kebab, pascal, camel, title }: FeatureNames): string {
    return `import { Button, Card, Stack, Text } from '@alecsibilia/ui-kit/ui'

${importOf([`${camel}CountLabel`, `type ${pascal}Model`, `type ${pascal}Msg`], `../models/${kebab}.model.ts`)}

/**
 * The ${kebab} panel: dumb JSX over the model's state. It reads selectors
 * and sends Messages; the island owns the model.
 */
export function ${pascal}Panel(props: {
    readonly state: ${pascal}Model
    readonly send: (msg: ${pascal}Msg) => void
}) {
    return (
        <Card title="${title}" testId="${kebab}-card">
            <Stack gap="sm">
                <Text>{${camel}CountLabel(props.state)}</Text>
                <Stack direction="row" gap="xs">
                    <Button
                        size="sm"
                        testId="${kebab}-increment"
                        onClick={() => props.send({ _tag: 'Incremented' })}
                    >
                        Add one
                    </Button>
                    <Button
                        size="sm"
                        testId="${kebab}-decrement"
                        onClick={() => props.send({ _tag: 'Decremented' })}
                    >
                        Take one
                    </Button>
                    <Button
                        size="sm"
                        variant="danger"
                        testId="${kebab}-reset"
                        onClick={() => props.send({ _tag: 'Reset' })}
                    >
                        Reset
                    </Button>
                </Stack>
            </Stack>
        </Card>
    )
}
`
}

function viewTestFile({ kebab, pascal, title }: FeatureNames): string {
    return `import { join } from 'node:path'

import { renderHtml, runViewProbe } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import { ${pascal}Panel } from './${kebab}-panel.tsx'

import { initial${pascal}Model } from '../models/${kebab}.model.ts'

describe('${kebab}-panel', () => {
    it('renders the count and its buttons in the server markup', () => {
${fit(
    `        const page = renderHtml({ view: ${pascal}Panel, state: initial${pascal}Model })`,
    `        const page = renderHtml({\n            view: ${pascal}Panel,\n            state: initial${pascal}Model,\n        })`
)}
        expect(page.html).toContain('${title}: 0')
        expect(page.getByRole('button', 'Add one').textContent).toContain(
            'Add one'
        )
    })

    it('sends a Message for each button a user clicks (the view probe)', () => {
        const out = runViewProbe({
            probe: join(import.meta.dir, '${kebab}-panel.view.probe.tsx'),
        })
        expect(out).toEqual({
            sent: [{ _tag: 'Incremented' }, { _tag: 'Reset' }],
        })
    })
})
`
}

function viewProbeFile({ kebab, pascal }: FeatureNames): string {
    return `/**
 * The ${kebab} panel's view probe: \`${kebab}-panel.test.ts\` runs it with
 * \`runViewProbe\` (Solid's browser build, the kit's DOM preload). It drives
 * the panel like a user and prints the Messages it sent as JSON.
 */
import { renderView } from '@alecsibilia/ui-kit/test/view'

import { ${pascal}Panel } from './${kebab}-panel.tsx'

import { initial${pascal}Model } from '../models/${kebab}.model.ts'

${fit(
    `const view = renderView({ view: ${pascal}Panel, state: initial${pascal}Model })`,
    `const view = renderView({\n    view: ${pascal}Panel,\n    state: initial${pascal}Model,\n})`
)}
view.click('button', 'Add one')
view.click('button', 'Reset')

console.log(JSON.stringify({ sent: view.sent }))
`
}

function islandFile({ kebab, pascal }: FeatureNames): string {
    return `import { createModel } from '@alecsibilia/ui-kit/view'

${importOf([`initial${pascal}Model`, `update${pascal}`], `../models/${kebab}.model.ts`)}
${importOf([`${pascal}Panel`], `../views/${kebab}-panel.tsx`)}

/** Island: the ${kebab} panel, with its island-local model. */
export default function ${pascal}Island() {
    const [state, send] = createModel({
        init: initial${pascal}Model,
        update: update${pascal},
    })
    return <${pascal}Panel state={state()} send={send} />
}
`
}

function pageFile({ kebab, pascal, camel }: FeatureNames): string {
    return `import { Island } from '@alecsibilia/ui-kit/view'

import { islands } from '../islands.ts'

/** \`/${kebab}\`: static HTML around the ${kebab} island. */
export default function ${pascal}Page() {
    return <Island of={islands.${camel}} props={{}} />
}
`
}

/** The starter files for a feature, paths from the app's folder. */
export function starterFiles(names: FeatureNames): StarterFile[] {
    const { kebab } = names
    return [
        { path: `src/models/${kebab}.model.ts`, content: modelFile(names) },
        {
            path: `src/models/${kebab}.model.test.ts`,
            content: modelTestFile(names),
        },
        { path: `src/views/${kebab}-panel.tsx`, content: viewFile(names) },
        {
            path: `src/views/${kebab}-panel.test.ts`,
            content: viewTestFile(names),
        },
        {
            path: `src/views/${kebab}-panel.view.probe.tsx`,
            content: viewProbeFile(names),
        },
        { path: `src/islands/${kebab}-island.tsx`, content: islandFile(names) },
        { path: `src/pages/${kebab}-page.tsx`, content: pageFile(names) },
    ]
}

/** The island table entry (`src/islands.ts`), lines relative to the table's indent. */
export function islandEntry({ kebab, camel }: FeatureNames): string {
    return `${camel}: {
    wake: 'load',
    load: () => import('./islands/${kebab}-island.tsx'),
},`
}

/**
 * The route table entry (`src/routes.ts`), lines relative to the table's
 * indent. A starter page is `noindex` (out of the sitemap) until its head
 * is written and the `robots` line dropped.
 */
export function routeEntry({ kebab, pascal, title }: FeatureNames): string {
    return `${pascal}: {
    path: '/${kebab}',
    render: 'ssr',
    head: {
        title: '${title}',
        description: 'The ${kebab} feature.',
        robots: 'noindex',
    },
    page: lazyPage(() => import('./pages/${kebab}-page.tsx')),
},`
}
