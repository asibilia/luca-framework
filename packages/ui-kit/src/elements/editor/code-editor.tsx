/** @jsxImportSource @solidjs/web */

import {
    defaultKeymap,
    history,
    historyKeymap,
    indentLess,
    insertTab,
} from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import {
    bracketMatching,
    HighlightStyle,
    indentUnit,
    syntaxHighlighting,
} from '@codemirror/language'
import { EditorState, RangeSetBuilder } from '@codemirror/state'
import {
    Decoration,
    drawSelection,
    EditorView,
    highlightActiveLine,
    keymap,
    lineNumbers,
    ViewPlugin,
    type DecorationSet,
    type ViewUpdate,
} from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import {
    createEffect,
    createSignal,
    onSettled,
    Show,
    untrack,
    type Element as SolidElement,
} from 'solid-js'

import { Badge, Button } from '../../ui/index.ts'

const FEEDBACK_LINE_RE = /\/\/\s*FEEDBACK:|\{\/\*\s*FEEDBACK:/

function createHighlightStyle(): HighlightStyle {
    return HighlightStyle.define([
        {
            tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword],
            color: '#c792ea',
        },
        { tag: [t.string, t.special(t.string), t.regexp], color: '#a5d6a7' },
        { tag: [t.number, t.bool, t.null, t.atom], color: '#f78c6c' },
        {
            tag: [t.lineComment, t.blockComment],
            color: '#6b7589',
            fontStyle: 'italic',
        },
        {
            tag: [t.function(t.variableName), t.function(t.propertyName)],
            color: '#7aa2ff',
        },
        { tag: [t.typeName, t.className, t.namespace], color: '#ffcb6b' },
        { tag: t.tagName, color: '#f07178' },
        { tag: t.angleBracket, color: '#89a0c4' },
        { tag: t.attributeName, color: '#ffcb6b' },
        {
            tag: [t.propertyName, t.definition(t.variableName)],
            color: '#82aaff',
        },
        { tag: [t.operator, t.punctuation, t.bracket], color: '#9aa3b5' },
    ])
}

function createEditorTheme() {
    return EditorView.theme(
        {
            '&': {
                color: '#e6e8ee',
                backgroundColor: '#0b0d11',
                width: '100%',
                minWidth: '0',
                fontSize: '12.5px',
            },
            '&.cm-focused': { outline: 'none' },
            '.cm-content:focus, .cm-content:focus-visible': { outline: 'none' },
            '.cm-scroller': {
                fontFamily:
                    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                lineHeight: '20px',
                overflowX: 'auto',
                overflowY: 'visible',
            },
            '.cm-content': { caretColor: '#e6e8ee', padding: '8px 0' },
            '.cm-cursor': { borderLeftColor: '#e6e8ee' },
            '.cm-gutters': {
                backgroundColor: '#0b0d11',
                color: '#5b6475',
                border: 'none',
            },
            '.cm-activeLine': { backgroundColor: '#ffffff08' },
            '.cm-activeLineGutter': {
                backgroundColor: 'transparent',
                color: '#9aa3b5',
            },
            '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection':
                { backgroundColor: '#2d4fa8aa' },
            '.cm-feedback-line': {
                backgroundColor: '#e0a93b24',
                boxShadow: 'inset 3px 0 0 #e0a93b',
                fontWeight: '700',
            },
            '.cm-feedback-line span': {
                color: '#ffd37a !important',
                fontStyle: 'normal !important',
            },
        },
        { dark: true }
    )
}

function createFeedbackPlugin() {
    const feedbackMark = Decoration.line({ class: 'cm-feedback-line' })

    const feedbackDecorations = (view: EditorView): DecorationSet => {
        const builder = new RangeSetBuilder<Decoration>()
        for (const { from, to } of view.visibleRanges) {
            for (let pos = from; pos <= to;) {
                const line = view.state.doc.lineAt(pos)
                if (FEEDBACK_LINE_RE.test(line.text)) {
                    builder.add(line.from, line.from, feedbackMark)
                }
                pos = line.to + 1
            }
        }
        return builder.finish()
    }

    return ViewPlugin.fromClass(
        class {
            decorations: DecorationSet
            constructor(view: EditorView) {
                this.decorations = feedbackDecorations(view)
            }
            update(update: ViewUpdate) {
                if (update.docChanged || update.viewportChanged) {
                    this.decorations = feedbackDecorations(update.view)
                }
            }
        },
        { decorations: (v) => v.decorations }
    )
}

/**
 * The page's CSP nonce, read from a nonce'd script the server rendered
 * (Solid's hydration script carries the per-request nonce). Browsers hide
 * the `nonce` attribute value from the DOM, but expose it on the element's
 * `nonce` property to same-origin script. Returns `""` when there is none
 * (dev, or a hash-based prerendered page).
 */
function pageNonce(): string {
    if (typeof document === 'undefined') return ''
    const script = document.querySelector<HTMLScriptElement>('script[nonce]')
    return script?.nonce ?? ''
}

export interface CodeEditorSurfaceProps {
    readonly snippetId: string
    readonly filename: string
    readonly value: string
    readonly startLine?: number
    readonly modified: boolean
    readonly feedbackCount: number
    readonly onChange: (nextCode: string) => void
    readonly onReset: () => void
}

/**
 * Editable CodeMirror 6 TSX snippet surface with amber `// FEEDBACK:` line
 * highlighting, Tab/Shift-Tab indentation, Escape-then-Tab keyboard exit,
 * `+ // FEEDBACK:` insertion, Reset, and Copy actions.
 *
 * Exported exclusively via `@alecsibilia/ui-kit/elements/editor` so it stays
 * isolated inside lazy client `<Island>` chunks and never bloats the main app
 * bundle.
 */
export function CodeEditorSurface(props: CodeEditorSurfaceProps): SolidElement {
    const [copied, setCopied] = createSignal(false)
    let hostEl: HTMLDivElement | undefined
    let view: EditorView | undefined
    let silent = false

    /**
     * Creates the CodeMirror view for the current snippet. Re-run when
     * `snippetId` changes (the surface stays mounted; only the editor, its
     * history and line numbering are rebuilt for the new file).
     *
     * CSP: CodeMirror injects its theme as a `<style>` element. On SSR pages,
     * `EditorView.cspNonce` stamps that element with the page nonce so a strict
     * `style-src 'self' 'nonce-…'` allows it. Prerendered pages have no nonce
     * and need `prerenderedInlineStyles: true` in `src/security.ts`.
     */
    const mount = (parent: HTMLDivElement): void => {
        // One-time capture of the snippet this editor is built for (re-run on
        // snippet change); later value changes go through the sync effect.
        const initial = untrack(() => ({
            doc: props.value,
            filename: props.filename,
            baseLine: props.startLine ?? 1,
        }))
        let tabReleased = false
        const baseLine = initial.baseLine
        const nonce = pageNonce()

        const cmView = new EditorView({
            parent,
            state: EditorState.create({
                doc: initial.doc,
                extensions: [
                    lineNumbers({
                        formatNumber: (lineNo) => String(lineNo + baseLine - 1),
                    }),
                    history(),
                    drawSelection(),
                    highlightActiveLine(),
                    bracketMatching(),
                    indentUnit.of('  '),
                    EditorState.tabSize.of(2),
                    javascript({ jsx: true, typescript: true }),
                    syntaxHighlighting(createHighlightStyle()),
                    createEditorTheme(),
                    ...(nonce ? [EditorView.cspNonce.of(nonce)] : []),
                    createFeedbackPlugin(),
                    keymap.of([
                        {
                            key: 'Escape',
                            run: () => {
                                tabReleased = true
                                return true
                            },
                        },
                        {
                            key: 'Tab',
                            run: (v) => (tabReleased ? false : insertTab(v)),
                            shift: (v) => (tabReleased ? false : indentLess(v)),
                        },
                        ...defaultKeymap,
                        ...historyKeymap,
                    ]),
                    EditorView.contentAttributes.of({
                        'aria-label': `${initial.filename} code editor (TSX). Press Escape then Tab to leave the editor.`,
                    }),
                    EditorView.domEventHandlers({
                        keydown: (e) => {
                            if (e.key !== 'Escape' && e.key !== 'Tab')
                                tabReleased = false
                        },
                        blur: () => {
                            tabReleased = false
                        },
                    }),
                    EditorView.updateListener.of((u) => {
                        if (u.docChanged && !silent) {
                            const next = u.state.doc.toString()
                            untrack(() => props.onChange(next))
                        }
                    }),
                ],
            }),
        })

        view = cmView
    }

    onSettled(() => {
        const parent = hostEl
        if (!parent || typeof window === 'undefined') return
        mount(parent)
        return () => {
            view?.destroy()
            view = undefined
        }
    })

    // Another snippet in the same surface: rebuild the editor for it.
    createEffect(
        () => props.snippetId,
        () => {
            if (!view || !hostEl) return
            view.destroy()
            view = undefined
            mount(hostEl)
        },
        { defer: true }
    )

    // Sync external updates (e.g. Reset button or localStorage hydration) cleanly
    createEffect(
        () => props.value,
        (nextVal) => {
            if (!view) return
            const current = view.state.doc.toString()
            if (current === nextVal) return
            silent = true
            view.dispatch({
                changes: { from: 0, to: current.length, insert: nextVal },
            })
            silent = false
        },
        { defer: true }
    )

    const insertFeedback = () => {
        if (!view) return
        const line = view.state.doc.lineAt(view.state.selection.main.head)
        const ins = '\n// FEEDBACK: '
        view.dispatch({
            changes: { from: line.to, insert: ins },
            selection: { anchor: line.to + ins.length },
            scrollIntoView: true,
        })
        view.focus()
    }

    const copyCode = () => {
        const text = view ? view.state.doc.toString() : props.value
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(text).then(() => {
                setCopied(true)
                setTimeout(() => setCopied(false), 1600)
            })
        }
    }

    return (
        <div
            class={[
                'ui-codeblock',
                { 'ui-codeblock--modified': props.modified },
            ]}
            data-testid={`editor-${props.snippetId}`}
        >
            <div class="ui-codeblock-head">
                <span class="ui-codeblock-file">{props.filename}</span>
                <div class="ui-codeblock-actions">
                    <Badge tone="violet">CodeMirror · Active</Badge>
                    <Show when={props.feedbackCount > 0}>
                        <Badge tone="warning">
                            {`${props.feedbackCount} feedback`}
                        </Badge>
                    </Show>
                    <Show when={props.modified}>
                        <Badge tone="info">Edited</Badge>
                    </Show>
                    <Button
                        size="sm"
                        variant="primary"
                        testId={`insert-feedback-${props.snippetId}`}
                        onClick={insertFeedback}
                    >
                        + // FEEDBACK:
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        testId={`reset-snippet-${props.snippetId}`}
                        disabled={!props.modified}
                        onClick={() => props.onReset()}
                    >
                        Reset
                    </Button>
                    <Button size="sm" variant="ghost" onClick={copyCode}>
                        {copied() ? 'Copied' : 'Copy'}
                    </Button>
                </div>
            </div>
            <div
                class="ui-codeeditor-host"
                ref={(el) => {
                    hostEl = el
                }}
            />
        </div>
    )
}
