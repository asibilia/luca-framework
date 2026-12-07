import { isHtmlJsxSource, isTestFile, locate } from '../app-layout.js'
import { filenameOf, moduleSourceVisitor } from '../ast.js'

/**
 * The kit's second JSX source, `@alecsibilia/ui-kit/ui/html` (plain HTML
 * and SVG tags), belongs to app components only. Outside the app's
 * `src/components/`, a `@jsxImportSource @alecsibilia/ui-kit/ui/html`
 * pragma or any import of that subpath (or its `jsx-runtime`) is reported,
 * so pages, islands and views stay on the closed kit. Tests, probes and
 * type checks are skipped.
 */
const PRAGMA = /@jsxImportSource\s+(\S+)/

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'The `/ui/html` JSX source (plain HTML and SVG tags) is used only in app components under `src/components/`: no pragma or import of it anywhere else.',
        },
        messages: {
            outside:
                'Plain HTML and SVG tags are allowed only in src/components/. Use a kit part, or move this into an app component.',
        },
        schema: [],
    },
    create(context) {
        const filename = filenameOf(context)
        if (isTestFile(filename)) return {}
        const where = locate(filename)
        if (where?.area === 'src' && where.layer === 'components') return {}
        const report = (node) => context.report({ node, messageId: 'outside' })
        return {
            Program: () => {
                for (const comment of context.sourceCode.getAllComments()) {
                    const source = PRAGMA.exec(comment.value)?.[1]
                    if (isHtmlJsxSource(source)) report(comment)
                }
            },
            ...moduleSourceVisitor((node, source) => {
                if (isHtmlJsxSource(source)) report(node)
            }),
        }
    },
}
