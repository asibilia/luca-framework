import * as vscode from 'vscode'

import { editorLines } from './diff-toolbar'
import type {
    WalkDiffToolbar,
    WalkHost,
    WalkStatusAction,
    WalkStopItem,
    WalkThread,
} from './walk-host'

/**
 * The real `WalkHost` (#752, section 2): wiring only. It shows what the
 * app asks for with VS Code's own parts, and hands webview messages back
 * through `onPanelMessage`. No rule of Luca Walk lives here.
 */

type PanelMessage = { panel: string; message: unknown }

const WEBVIEW_OPTIONS = { enableScripts: true }

/** Runs on a click or Enter on a stop; registered, never contributed. */
const PICK_STOP_COMMAND = 'lucaWalk.pickStop'

const stopsView = () => {
    let items: WalkStopItem[] = []
    const changed = new vscode.EventEmitter<void>()
    const provider: vscode.TreeDataProvider<WalkStopItem> = {
        onDidChangeTreeData: changed.event,
        getChildren: () => items,
        getTreeItem: (item) => {
            const tree = new vscode.TreeItem(item.label)
            tree.description = item.description
            tree.id = item.stop_id
            tree.contextValue = 'stop'
            tree.command = {
                command: PICK_STOP_COMMAND,
                title: item.label,
                arguments: [item.stop_id],
            }
            return tree
        },
    }
    return {
        provider,
        show: (next: WalkStopItem[]) => {
            items = next
            changed.fire()
        },
    }
}

const contextView = ({
    onPanelMessage,
}: {
    onPanelMessage: (event: PanelMessage) => void
}) => {
    let html = ''
    let view: vscode.WebviewView | null = null
    const provider: vscode.WebviewViewProvider = {
        resolveWebviewView: (resolved) => {
            view = resolved
            resolved.webview.options = WEBVIEW_OPTIONS
            resolved.webview.html = html
            resolved.webview.onDidReceiveMessage((message: unknown) =>
                onPanelMessage({ panel: 'context', message })
            )
            resolved.onDidDispose(() => {
                view = null
            })
        },
    }
    return {
        provider,
        show: (next: string) => {
            html = next
            if (view !== null) view.webview.html = next
        },
    }
}

/** What the owner did to a draft in a comment thread. */
export type DraftEvents = {
    onDraftAdded: (added: {
        uri: string
        start_line: number
        end_line: number
        body: string
    }) => void
    onDraftEdited: (edited: { draft_id: string; body: string }) => void
    onDraftDeleted: (deleted: { draft_id: string }) => void
}

/** The thread menu commands; registered here, placed by the manifest's menus. */
const SAVE_DRAFT = 'lucaWalk.saveDraft'
const EDIT_DRAFT = 'lucaWalk.editDraft'
const SAVE_DRAFT_EDIT = 'lucaWalk.saveDraftEdit'
const DELETE_DRAFT = 'lucaWalk.deleteDraft'

/** A shown comment, with the draft it is, when it is one. */
type ShownComment = vscode.Comment & { draft_id: string | null }

const commentThreads = ({
    events,
    context,
}: {
    events: DraftEvents
    context: vscode.ExtensionContext
}) => {
    const controller = vscode.comments.createCommentController(
        'lucaWalk',
        'Luca Walk'
    )
    controller.commentingRangeProvider = {
        provideCommentingRanges: (document) => [
            new vscode.Range(0, 0, Math.max(document.lineCount - 1, 0), 0),
        ],
    }
    let shown: vscode.CommentThread[] = []
    const show = (threads: WalkThread[]) => {
        for (const thread of shown) thread.dispose()
        shown = threads.map((thread) => {
            const comments: ShownComment[] = thread.comments.map(
                ({ author, body }) => ({
                    author: { name: author },
                    body: new vscode.MarkdownString(body),
                    mode: vscode.CommentMode.Preview,
                    contextValue: thread.draft_id === undefined ? '' : 'draft',
                    draft_id: thread.draft_id ?? null,
                })
            )
            const made = controller.createCommentThread(
                vscode.Uri.parse(thread.uri),
                new vscode.Range(
                    thread.start_line - 1,
                    0,
                    thread.end_line - 1,
                    0
                ),
                comments
            )
            made.label = thread.label
            made.canReply = false
            made.contextValue = thread.read_only ? '' : 'draft'
            return made
        })
    }
    const bodyOf = (body: string | vscode.MarkdownString) =>
        typeof body === 'string' ? body : body.value
    context.subscriptions.push(
        controller,
        vscode.commands.registerCommand(
            SAVE_DRAFT,
            ({ thread, text }: vscode.CommentReply) => {
                const range = thread.range
                thread.dispose()
                if (range === undefined) return
                events.onDraftAdded({
                    uri: thread.uri.toString(),
                    start_line: range.start.line + 1,
                    end_line: range.end.line + 1,
                    body: text,
                })
            }
        ),
        vscode.commands.registerCommand(EDIT_DRAFT, (comment: ShownComment) => {
            comment.mode = vscode.CommentMode.Editing
            for (const thread of shown) {
                if (thread.comments.includes(comment)) {
                    thread.comments = [...thread.comments]
                }
            }
        }),
        vscode.commands.registerCommand(
            SAVE_DRAFT_EDIT,
            (comment: ShownComment) => {
                const { draft_id } = comment
                if (draft_id === null) return
                events.onDraftEdited({ draft_id, body: bodyOf(comment.body) })
            }
        ),
        vscode.commands.registerCommand(
            DELETE_DRAFT,
            (comment: ShownComment) => {
                const { draft_id } = comment
                if (draft_id !== null) events.onDraftDeleted({ draft_id })
            }
        )
    )
    return { show }
}

/** The context key the diff title bar's icons show on (#807, section 5). */
const ON_CURRENT_STOP = 'lucaWalk.onCurrentStop'

/** The diff toolbar as CodeLens: one lens per item, all on its line. */
const diffToolbarLenses = ({
    context,
}: {
    context: vscode.ExtensionContext
}) => {
    let shown: WalkDiffToolbar | null = null
    const changed = new vscode.EventEmitter<void>()
    const provider: vscode.CodeLensProvider = {
        onDidChangeCodeLenses: changed.event,
        provideCodeLenses: (document) => {
            if (shown === null || document.uri.toString() !== shown.uri) {
                return []
            }
            const line = Math.max(shown.line - 1, 0)
            const range = new vscode.Range(line, 0, line, 0)
            return shown.items.map(
                (item) =>
                    new vscode.CodeLens(range, {
                        title: item.text,
                        tooltip: item.tooltip,
                        command: item.command,
                    })
            )
        },
    }
    context.subscriptions.push(
        changed,
        vscode.languages.registerCodeLensProvider({ scheme: 'file' }, provider)
    )
    return {
        show: (next: WalkDiffToolbar | null) => {
            shown = next
            changed.fire()
        },
    }
}

/**
 * The real host, registering its views on `context`.
 *
 * @param onPanelMessage - Gets every message a webview sends.
 */
export const createVscodeHost = ({
    context,
    onPanelMessage,
    onStopPicked,
    draft_events,
}: {
    context: vscode.ExtensionContext
    onPanelMessage: (event: PanelMessage) => void
    onStopPicked: (picked: { stop_id: string }) => void
    draft_events: DraftEvents
}): WalkHost => {
    const panels = new Map<string, vscode.WebviewPanel>()
    const stops = stopsView()
    const contextBox = contextView({ onPanelMessage })
    const threads = commentThreads({ events: draft_events, context })
    const diffToolbar = diffToolbarLenses({ context })
    const stopsTree = vscode.window.createTreeView('lucaWalk.stops', {
        treeDataProvider: stops.provider,
    })
    const badge = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Left
    )
    const statusActions = new Map<
        string,
        { item: vscode.StatusBarItem; priority: number }
    >()
    const showStatusActions = (items: WalkStatusAction[]) => {
        const keep = new Set(items.map(({ id }) => id))
        for (const [id, entry] of statusActions) {
            if (keep.has(id)) continue
            entry.item.hide()
            entry.item.dispose()
            statusActions.delete(id)
        }
        const base_priority = 100
        items.forEach((action, index) => {
            const priority = base_priority - index
            const existing = statusActions.get(action.id)
            let item: vscode.StatusBarItem
            if (existing !== undefined && existing.priority === priority) {
                item = existing.item
            } else {
                if (existing !== undefined) {
                    existing.item.hide()
                    existing.item.dispose()
                }
                item = vscode.window.createStatusBarItem(
                    vscode.StatusBarAlignment.Left,
                    priority
                )
                statusActions.set(action.id, { item, priority })
            }
            item.text = action.text
            item.tooltip = action.tooltip
            item.command = action.command
            item.show()
        })
    }
    context.subscriptions.push(
        stopsTree,
        badge,
        {
            dispose: () => {
                for (const entry of statusActions.values()) {
                    entry.item.hide()
                    entry.item.dispose()
                }
                statusActions.clear()
            },
        },
        vscode.commands.registerCommand(PICK_STOP_COMMAND, (stop_id: string) =>
            onStopPicked({ stop_id })
        ),
        vscode.window.registerWebviewViewProvider(
            'lucaWalk.context',
            contextBox.provider
        )
    )

    return {
        workspaceFolder: async () =>
            vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? null,
        activeEditor: async () => {
            const editor = vscode.window.activeTextEditor
            if (editor === undefined) return null
            const { start, end, isEmpty } = editor.selection
            return {
                uri: editor.document.uri.toString(),
                ...editorLines({ start, end, is_empty: isEmpty }),
            }
        },
        askText: async ({ prompt }) =>
            (await vscode.window.showInputBox({ prompt })) ?? null,
        pick: async ({ placeholder, items }) =>
            (await vscode.window.showQuickPick(items, {
                placeHolder: placeholder,
            })) ?? null,
        showPanel: async ({ id, title, html }) => {
            const open = panels.get(id)
            if (open !== undefined) {
                open.title = title
                open.webview.html = html
                open.reveal()
                return
            }
            const made = vscode.window.createWebviewPanel(
                `lucaWalk.${id}`,
                title,
                vscode.ViewColumn.Active,
                WEBVIEW_OPTIONS
            )
            made.webview.html = html
            made.webview.onDidReceiveMessage((message: unknown) =>
                onPanelMessage({ panel: id, message })
            )
            made.onDidDispose(() => panels.delete(id))
            panels.set(id, made)
        },
        refreshPanel: async ({ id, html }) => {
            const open = panels.get(id)
            if (open !== undefined) open.webview.html = html
        },
        showContext: async ({ html }) => contextBox.show(html),
        showStops: async ({ items }) => stops.show(items),
        openDiff: async ({
            title,
            base_uri,
            head_uri,
            reveal_line,
            reveal_side,
        }) => {
            const line = Math.max(reveal_line - 1, 0)
            const range = new vscode.Range(line, 0, line, 0)
            const base = vscode.Uri.parse(base_uri)
            // `selection` places the cursor in the diff's right (head)
            // editor only; a base side change is revealed in its left one.
            await vscode.commands.executeCommand(
                'vscode.diff',
                base,
                vscode.Uri.parse(head_uri),
                title,
                reveal_side === 'head' ? { selection: range } : {}
            )
            if (reveal_side !== 'base') return
            const left = vscode.window.visibleTextEditors.find(
                (editor) => editor.document.uri.toString() === base.toString()
            )
            if (left === undefined) return
            left.selection = new vscode.Selection(range.start, range.end)
            left.revealRange(
                range,
                vscode.TextEditorRevealType.InCenterIfOutsideViewport
            )
        },
        openFolder: async ({ path }) => {
            await vscode.commands.executeCommand(
                'vscode.openFolder',
                vscode.Uri.file(path),
                { forceReuseWindow: true }
            )
        },
        showMessage: async ({ kind, text }) => {
            if (kind === 'error') await vscode.window.showErrorMessage(text)
            else await vscode.window.showInformationMessage(text)
        },
        startTerminal: async ({ name, cwd, command }) => {
            const terminal = vscode.window.createTerminal({ name, cwd })
            terminal.show()
            terminal.sendText(command)
        },
        showThreads: async ({ threads: next }) => threads.show(next),
        openUrl: async ({ url }) => {
            await vscode.env.openExternal(vscode.Uri.parse(url))
        },
        confirm: async ({ text, confirm_label }) =>
            (await vscode.window.showWarningMessage(
                text,
                { modal: true },
                confirm_label
            )) === confirm_label,
        showBadge: async (shown) => {
            if (shown === null) {
                badge.hide()
                return
            }
            badge.text = shown.text
            badge.tooltip = shown.tooltip
            badge.show()
        },
        showStatusActions: async ({ items }) => {
            showStatusActions(items)
        },
        copyText: async ({ text }) => {
            await vscode.env.clipboard.writeText(text)
        },
        showDiffToolbar: async (toolbar) => {
            diffToolbar.show(toolbar)
            await vscode.commands.executeCommand(
                'setContext',
                ON_CURRENT_STOP,
                toolbar !== null
            )
        },
    }
}
