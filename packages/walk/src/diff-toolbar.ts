import { stopLooksGood } from './stop-actions'
import type { WalkDiffToolbar, WalkEditor, WalkStatusAction } from './walk-host'
import type { WalkSession } from './walk-session'
import { documentOf } from './walk-uris'

/**
 * The toolbar on the current stop's diff (#807, section 5): CodeLens
 * items above the head-side change the cursor is in, shown only on the
 * current stop's files. Pure: the app only calls it.
 */

/** A position in a VS Code document: 0-based line and character. */
type Position = { line: number; character: number }

/**
 * The 1-based lines of a VS Code selection. A selection over several
 * lines that ends at character 0 selects none of its last line, so that
 * line is dropped.
 *
 * @example
 * editorLines({ start: { line: 4, character: 0 }, end: { line: 6, character: 0 }, is_empty: false })
 * // { start_line: 5, end_line: 6, has_selection: true }
 */
export const editorLines = ({
    start,
    end,
    is_empty,
}: {
    start: Position
    end: Position
    is_empty: boolean
}): { start_line: number; end_line: number; has_selection: boolean } => {
    const drops_last = end.line > start.line && end.character === 0
    return {
        start_line: start.line + 1,
        end_line: (drops_last ? end.line - 1 : end.line) + 1,
        has_selection: !is_empty,
    }
}

/**
 * The lines of a span, for labels and prompts.
 *
 * @example
 * linesText({ start_line: 5, end_line: 6 }) // 'lines 5–6'
 * linesText({ start_line: 5, end_line: 5 }) // 'line 5'
 */
export const linesText = ({
    start_line,
    end_line,
}: {
    start_line: number
    end_line: number
}): string =>
    start_line === end_line
        ? `line ${start_line}`
        : `lines ${start_line}–${end_line}`

/** The editor's selected lines, in order. */
export const orderedLines = ({ editor }: { editor: WalkEditor }) => ({
    start_line: Math.min(editor.start_line, editor.end_line),
    end_line: Math.max(editor.start_line, editor.end_line),
})

const itemsOf = ({
    looks_good,
    editor,
}: {
    looks_good: boolean
    editor: WalkEditor
}): WalkStatusAction[] => [
    {
        id: 'previous_stop',
        text: '$(chevron-left)',
        tooltip: 'Previous stop',
        command: 'lucaWalk.previousStop',
    },
    {
        id: 'next_stop',
        text: '$(chevron-right)',
        tooltip: 'Next stop',
        command: 'lucaWalk.nextStop',
    },
    looks_good
        ? {
              id: 'looks_good',
              text: '$(pass-filled) Looks good',
              tooltip: 'Every file in this stop looks good. Click to undo.',
              command: 'lucaWalk.markStopLooksGood',
          }
        : {
              id: 'looks_good',
              text: '$(check) Looks good',
              tooltip: 'Mark every file in this stop as looking good',
              command: 'lucaWalk.markStopLooksGood',
          },
    {
        id: 'comment_lines',
        text: editor.has_selection
            ? `$(comment) Comment on ${linesText(orderedLines({ editor }))}`
            : '$(comment) Comment on a line',
        tooltip: 'Comment on the selected lines',
        command: 'lucaWalk.commentOnLines',
    },
    ...(editor.has_selection
        ? [
              {
                  id: 'suggest_change',
                  text: '$(diff) Suggest a change',
                  tooltip: 'Suggest a change to the selected lines',
                  command: 'lucaWalk.suggestChange',
              },
          ]
        : []),
    {
        id: 'comment_file',
        text: '$(file) Comment on file',
        tooltip: 'Comment on this file',
        command: 'lucaWalk.commentOnFile',
    },
]

/**
 * The line the toolbar sits on: the start of the current stop's
 * head-side change in `path` holding `cursor`, else of the last one
 * starting above it, else of the first one; 1 when there is none.
 */
const toolbarLine = ({
    walk,
    stop_id,
    path,
    cursor,
}: {
    walk: WalkSession
    stop_id: string
    path: string
    cursor: number
}): number => {
    const stop = walk.story?.stops.find(({ id }) => id === stop_id)
    const here = (stop?.changes ?? [])
        .filter((change) => change.path === path && change.side === 'head')
        .toSorted((a, b) => a.start_line - b.start_line)
    const change =
        here.find(
            ({ start_line, end_line }) =>
                start_line <= cursor && cursor <= end_line
        ) ??
        here.findLast(({ start_line }) => start_line < cursor) ??
        here[0]
    return change?.start_line ?? 1
}

/**
 * The toolbar for `editor`: on a head-side checkout file of the current
 * stop (the walk's raw `current_stop_id`, so it stays after every stop
 * is walked); null anywhere else, and with no walk or browse.
 */
export const diffToolbarOf = ({
    walk,
    checkout,
    editor,
    approved_files,
}: {
    walk: WalkSession | null
    checkout: string
    editor: WalkEditor | null
    approved_files: string[]
}): WalkDiffToolbar | null => {
    if (walk === null || editor === null) return null
    const stop_id = walk.state().current_stop_id
    if (stop_id === null) return null
    const document = documentOf({ checkout, uri: editor.uri })
    if (document === null || document.side !== 'head') return null
    const paths = walk.filesOf({ stop_id })
    if (paths === null || !paths.includes(document.path)) return null
    return {
        uri: editor.uri,
        line: toolbarLine({
            walk,
            stop_id,
            path: document.path,
            cursor: orderedLines({ editor }).start_line,
        }),
        items: itemsOf({
            looks_good: stopLooksGood({ paths, approved_files }),
            editor,
        }),
    }
}

/** Whether two toolbars draw the same, field by field. */
export const sameToolbar = ({
    a,
    b,
}: {
    a: WalkDiffToolbar | null
    b: WalkDiffToolbar | null
}): boolean => {
    if (a === null || b === null) return a === b
    return (
        a.uri === b.uri &&
        a.line === b.line &&
        a.items.length === b.items.length &&
        a.items.every((item, at) => {
            const other = b.items[at]
            return (
                other !== undefined &&
                item.id === other.id &&
                item.text === other.text &&
                item.tooltip === other.tooltip &&
                item.command === other.command
            )
        })
    )
}
