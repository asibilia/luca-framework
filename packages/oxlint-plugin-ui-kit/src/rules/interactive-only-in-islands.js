import {
    calleeName,
    collectViewBindings,
    filenameOf,
    isHandlerName,
    isIslandCode,
    isSendCallee,
    jsxAttributeName,
    jsxTagName,
    unwrap,
} from '../ast.js'

/**
 * HEURISTIC, by file kind. Islands everywhere (framework-rules.md, owner
 * 2026-12-05): every page renders as static server HTML inside
 * `<NoHydration>`; only island code ships JS. So in a static file anything
 * interactive is dead code at runtime:
 *
 * - an event-handler prop (`on[A-Z]*`) on any element, including a kit
 *   `<Form>` (`onSubmit` is its JS-only enhancement; without JS the form
 *   still posts, so a static page drops `onSubmit` or moves the form into an
 *   island);
 * - `createModel(...)` (a local model whose `update`, Commands,
 *   `subscriptions` and `listens` never run; a static page reads the page
 *   model with `usePageModel(def)` instead, which renders its init state);
 * - calling a `send` (`send(...)`, `props.send*(...)`) outside a handler;
 * - a nested island (`<Island load={...}>`, the client-only widget form
 *   meant for inside a hydrated island): a static page renders a table
 *   entry, `<Island of={islands.name}>`;
 * - the kit's live parts (`<LiveCursors>`, `<CollabText>`): in static HTML
 *   they render once and never connect. Cursors go in through the island
 *   table (`@alecsibilia/ui-kit/live/cursors`), the collab part through a client-only
 *   island module;
 * - the kit's scripted parts: `<Dialog>` opens with `showModal()` and
 *   `<Tooltip>` opens on hover and focus, so in static HTML they never open;
 * - the kit's `<PointerDrag>` and `<ChartHandle>` (`/ui/chart`): they keep
 *   pointer state themselves, so in static HTML they never drag, step or
 *   send.
 *
 * Island code, where all of this is allowed, is (1) a file whose path
 * matches `islandFiles` (regexes; default: a hydrated island module
 * `*-island.tsx`, a client-only island module `*-island.lazy.tsx`, or anything
 * in an `islands/` folder), or (2) any module the island table reaches:
 * each `load: () => import(...)` in `src/islands.ts` (`defineIslands`) and,
 * transitively, every relative module those import (type-only imports
 * skipped). Option `islandTable` (path from the working directory)
 * overrides the nearest-`src/islands.ts` lookup. Every other app file is
 * static. Limit: a view shared by a static page and an island counts as
 * island code, so its handlers are not reported. The
 * `<Island>` element itself is exempt (its `send` / `load` attributes), but
 * not its `fallback` or children written inline in a static file: island
 * JS comes only from the `load` chunk.
 */
/** Kit parts that only work as island code (they connect to live rooms after hydration). */
const LIVE_KIT_PARTS = new Set(['LiveCursors', 'CollabText'])
/**
 * Kit parts that need JS to work at all (`<Dialog>` opens with
 * `showModal()`; `<Tooltip>` opens on hover and focus). `<Popover>` is not
 * here: `popovertarget` opens it with JS off.
 */
const SCRIPTED_KIT_PARTS = new Set(['Dialog', 'Tooltip'])
/** Kit parts that keep browser state themselves (pointer drags, chart handles). */
const ISLAND_KIT_PARTS = new Set(['PointerDrag', 'ChartHandle'])

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '(Heuristic) Static (non-island) app files have no event handlers, `createModel` or `send` calls: only island code ships JS.',
        },
        messages: {
            handler:
                '`{{name}}` on <{{tag}}> never runs: this file renders as static HTML (islands everywhere). Move the interactive part into an island (an entry of the island table, `src/islands.ts`).',
            formHandler:
                '`<Form {{name}}>` never runs in a static file. The form still posts without JS; drop `{{name}}`, or move the form into an island to enhance it.',
            createModel:
                '`createModel` in a static file never updates (no JS ships here). Read shared state with `usePageModel(def)` and move interaction into an island.',
            send: '`{{name}}(...)` never runs in a static file. Only island code sends Messages.',
            liveKitPart:
                '`<{{tag}}>` is a live kit part: in a static file it renders once and never connects. Render it from island code (cursors: an island table entry over `@alecsibilia/ui-kit/live/cursors`; the collab part: a client-only island module).',
            scriptedKitPart:
                '`<{{tag}}>` opens only with JS (`<Dialog>`: `showModal()`; `<Tooltip>`: hover and focus): in a static file it never opens. Render it from island code, or use `<Popover>`, which works with JS off.',
            islandKitPart:
                '`<{{tag}}>` keeps pointer state itself: in a static file it never drags, steps or sends. Render it from island code.',
            nestedIsland:
                '`<Island load>` is a client-only widget inside a hydrated island. On a static page, add the island to the island table (`defineIslands`) and render `<Island of={islands.name}>`.',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    islandFiles: { type: 'array', items: { type: 'string' } },
                    islandTable: { type: 'string' },
                },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        if (isIslandCode(filenameOf(context), context.options?.[0] ?? {}))
            return {}
        let sendNames = new Set()
        const isIslandElementAttribute = (attribute) =>
            jsxTagName(attribute.parent) === 'Island'
        const insideHandler = (node) => {
            for (let a = node.parent; a; a = a.parent) {
                if (
                    a.type === 'JSXAttribute' &&
                    isHandlerName(jsxAttributeName(a))
                )
                    return true
            }
            return false
        }
        return {
            Program: (program) => {
                sendNames = collectViewBindings(program).sendNames
            },
            JSXOpeningElement: (node) => {
                const tag = jsxTagName(node)
                if (LIVE_KIT_PARTS.has(tag)) {
                    context.report({
                        node,
                        messageId: 'liveKitPart',
                        data: { tag },
                    })
                    return
                }
                if (SCRIPTED_KIT_PARTS.has(tag)) {
                    context.report({
                        node,
                        messageId: 'scriptedKitPart',
                        data: { tag },
                    })
                    return
                }
                if (ISLAND_KIT_PARTS.has(tag)) {
                    context.report({
                        node,
                        messageId: 'islandKitPart',
                        data: { tag },
                    })
                    return
                }
                if (tag !== 'Island') return
                const names = node.attributes.map(jsxAttributeName)
                if (names.includes('load') && !names.includes('of'))
                    context.report({ node, messageId: 'nestedIsland' })
            },
            JSXAttribute: (node) => {
                const name = jsxAttributeName(node)
                if (!isHandlerName(name) || isIslandElementAttribute(node))
                    return
                const tag = jsxTagName(node.parent) ?? 'element'
                context.report({
                    node,
                    messageId: tag === 'Form' ? 'formHandler' : 'handler',
                    data: { name, tag },
                })
            },
            CallExpression: (node) => {
                if (
                    calleeName(node.callee) === 'createModel' &&
                    unwrap(node.callee)?.type === 'Identifier'
                ) {
                    context.report({ node, messageId: 'createModel' })
                    return
                }
                if (
                    isSendCallee(node.callee, sendNames) &&
                    !insideHandler(node)
                ) {
                    const callee = unwrap(node.callee)
                    const name =
                        callee.type === 'Identifier'
                            ? callee.name
                            : `props.${calleeName(callee)}`
                    context.report({ node, messageId: 'send', data: { name } })
                }
            },
        }
    },
}
