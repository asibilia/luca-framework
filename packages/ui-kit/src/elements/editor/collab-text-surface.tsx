/** @jsxImportSource @solidjs/web */

import { defaultKeymap } from '@codemirror/commands'
import { Compartment, EditorState } from '@codemirror/state'
import {
    EditorView,
    keymap,
    placeholder as placeholderText,
} from '@codemirror/view'
/**
 * A collaborative plain-text editor surface (`@alecsibilia/ui-kit/elements/editor`):
 * CodeMirror 6 bound to a Yjs `Y.Text` through `y-codemirror.next` (remote
 * carets and selections from Yjs awareness). Client only: loaded by
 * `<CollabText>` inside a client-only island, never in the server bundle or the
 * shared client entry.
 *
 * It owns no document and no socket: `<CollabText>` creates the `Y.Doc`, the
 * awareness and the doc socket, and passes the text in. CSP: CodeMirror's
 * injected styles (the theme and y-codemirror's caret styles) carry the page's
 * nonce (`EditorView.cspNonce`) on SSR pages, as in the code editor.
 */
import {
    createEffect,
    onCleanup,
    onSettled,
    type Element as SolidElement,
} from 'solid-js'
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next'
import type { Awareness } from 'y-protocols/awareness'
import * as Y from 'yjs'

export interface CollabTextSurfaceProps {
    readonly text: Y.Text
    readonly awareness: Awareness
    /** Whether the viewer may type (reactive: access can change while open). */
    readonly editable: boolean
    /** Accessible name of the editor. */
    readonly label: string
    /** Shown while the text is empty (editable / read-only). */
    readonly placeholder: string
    readonly readOnlyPlaceholder: string
    readonly testId?: string
}

function createCollabTheme() {
    return EditorView.theme({
        '&': {
            fontSize: '14px',
            border: '1px solid #2a2f3a',
            borderRadius: '8px',
            background: '#0b0d11',
            color: '#e6e8ee',
        },
        '&.cm-focused': { outline: '2px solid #4c6ef5' },
        '.cm-content': {
            padding: '10px 12px',
            minHeight: '96px',
            caretColor: '#e6e8ee',
            fontFamily: 'system-ui, sans-serif',
            lineHeight: '1.5',
        },
        '.cm-placeholder': { color: '#6b7589' },
        '.cm-ySelectionInfo': {
            fontSize: '11px',
            padding: '1px 4px',
            fontFamily: 'system-ui, sans-serif',
        },
    })
}

/** The page's CSP nonce (see `code-editor.tsx`). */
function pageNonce(): string {
    if (typeof document === 'undefined') return ''
    return (
        document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce ?? ''
    )
}

function accessExtensions(editable: boolean, props: CollabTextSurfaceProps) {
    return [
        EditorState.readOnly.of(!editable),
        EditorView.editable.of(editable),
        placeholderText(
            editable ? props.placeholder : props.readOnlyPlaceholder
        ),
    ]
}

export function CollabTextSurface(props: CollabTextSurfaceProps): SolidElement {
    let host: HTMLDivElement | undefined
    let view: EditorView | undefined
    const access = new Compartment()

    onSettled(() => {
        if (!host) return
        const undo = new Y.UndoManager(props.text)
        const nonce = pageNonce()
        view = new EditorView({
            parent: host,
            state: EditorState.create({
                doc: props.text.toString(),
                extensions: [
                    ...(nonce ? [EditorView.cspNonce.of(nonce)] : []),
                    createCollabTheme(),
                    EditorView.lineWrapping,
                    EditorView.contentAttributes.of({
                        'aria-label': props.label,
                    }),
                    access.of(accessExtensions(props.editable, props)),
                    keymap.of([...yUndoManagerKeymap, ...defaultKeymap]),
                    yCollab(props.text, props.awareness, { undoManager: undo }),
                ],
            }),
        })
        return () => {
            view?.destroy()
            view = undefined
            undo.destroy()
        }
    })

    createEffect(
        () => props.editable,
        (editable) => {
            view?.dispatch({
                effects: access.reconfigure(accessExtensions(editable, props)),
            })
        },
        { defer: true }
    )

    onCleanup(() => view?.destroy())

    return (
        <div
            class="ui-collab-text"
            data-testid={props.testId}
            data-editable={props.editable ? 'true' : 'false'}
            ref={(el: HTMLDivElement) => {
                host = el
            }}
        />
    )
}
