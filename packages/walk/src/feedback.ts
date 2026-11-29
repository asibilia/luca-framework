import { randomUUID } from 'node:crypto'

import { linesText, orderedLines } from './diff-toolbar'
import {
    readDraftsFile,
    updateDrafts,
    type DraftComment,
    type Drafts,
} from './drafts-file'
import type { GitHubThread } from './github-conversation'
import type { PullRequestRef } from './pull-request-ref'
import type { WalkGit, WalkHost, WalkThread } from './walk-host'
import { baseUri, checkoutFileUri, documentOf } from './walk-uris'

/**
 * The owner's feedback, kept until it is sent (#752, section 10): line and
 * range comments, suggested changes, file and pull request comments, and
 * "looks good" marks, each saved to the drafts file at once.
 */

const DRAFT_LABEL = 'Draft'
const GITHUB_LABEL = 'On GitHub'
const DRAFT_AUTHOR = 'You'
const FENCE = '```'

/**
 * The feedback on `ref`, as its drafts file keeps it.
 *
 * @param base_sha - The commit `base` side drafts are shown against, the
 *   diff's base; null when it can't be read.
 * @param onApprovedChanged - Runs after a "looks good" mark changes.
 */
export const createFeedback = async ({
    host,
    git,
    walk_dir,
    ref,
    checkout,
    base_sha,
    head_sha,
    github_threads,
    onApprovedChanged,
    onDraftsChanged = async () => undefined,
}: {
    host: WalkHost
    /** Reads the checkout's committed files, for suggested changes. */
    git: WalkGit
    walk_dir: string
    ref: PullRequestRef
    checkout: string
    base_sha: string | null
    /** The head the pull request was loaded at, kept with each draft; null when unknown. */
    head_sha: string | null
    github_threads: GitHubThread[]
    onApprovedChanged: () => Promise<void>
    /** Runs whenever drafts are added, edited, deleted, or cleared after send. */
    onDraftsChanged?: () => Promise<void>
}) => {
    const error = (text: string) => host.showMessage({ kind: 'error', text })

    /** Tells the owner where a drafts file that couldn't be read went. */
    const setAside = (aside: string) =>
        error(
            `The drafts file of #${ref.number} could not be read, so it was moved to ${aside}. Luca Walk started a new one.`
        )

    const read = await readDraftsFile({ walk_dir, ref })
    if (read.set_aside !== null) await setAside(read.set_aside)
    let drafts: Drafts = read.drafts

    const threadOf = (comment: DraftComment): WalkThread | null => {
        if (comment.path === null) return null
        const uri =
            comment.side === 'base'
                ? base_sha === null
                    ? null
                    : baseUri({ path: comment.path, sha: base_sha })
                : checkoutFileUri({ checkout, path: comment.path })
        if (uri === null) return null
        return {
            uri,
            start_line: comment.start_line ?? 1,
            end_line: comment.end_line ?? comment.start_line ?? 1,
            label: DRAFT_LABEL,
            read_only: false,
            comments: [{ author: DRAFT_AUTHOR, body: comment.body }],
            draft_id: comment.id,
        }
    }

    /** A thread already on GitHub, shown read-only where it was left. */
    const githubThreadOf = (thread: GitHubThread): WalkThread | null => {
        const uri =
            thread.side === 'base'
                ? base_sha === null
                    ? null
                    : baseUri({ path: thread.path, sha: base_sha })
                : checkoutFileUri({ checkout, path: thread.path })
        if (uri === null) return null
        return {
            uri,
            start_line: thread.start_line,
            end_line: thread.end_line,
            label: GITHUB_LABEL,
            read_only: true,
            comments: thread.comments,
        }
    }

    const showThreads = () =>
        host.showThreads({
            threads: [
                ...github_threads.map(githubThreadOf),
                ...drafts.comments.map(threadOf),
            ].filter((thread) => thread !== null),
        })

    const update = async (change: (now: Drafts) => Drafts) => {
        drafts = await updateDrafts({
            walk_dir,
            ref,
            change,
            onSetAside: setAside,
        })
    }

    const keep = async (comment: Omit<DraftComment, 'id' | 'commit'>) => {
        await update((now) => ({
            ...now,
            comments: [
                ...now.comments,
                { id: randomUUID(), ...comment, commit: head_sha ?? undefined },
            ],
        }))
        await showThreads()
        await onDraftsChanged()
    }

    /** The open editor's file and side, or null after saying why not. */
    const openFile = async () => {
        const editor = await host.activeEditor()
        const document =
            editor === null ? null : documentOf({ checkout, uri: editor.uri })
        if (editor === null || document === null) {
            await error(`Open a file of #${ref.number} first.`)
            return null
        }
        return { ...document, editor }
    }

    /** Asks with `prompt`; null when cancelled or left empty. */
    const ask = async (prompt: string) => {
        const answer = await host.askText({ prompt })
        return answer === null || answer.trim() === '' ? null : answer
    }

    return {
        showThreads,

        /** Whether the owner marked `path` as looking good. */
        looksGood: (path: string) => drafts.approved_files.includes(path),

        /** The unsent comments, in the order they were made. */
        comments: () => drafts.comments,

        /** The files the owner marked as looking good. */
        approvedFiles: () => drafts.approved_files,

        /** The last review's commit and the head the marks were last checked at; null when never. */
        approvedChecked: () => drafts.approved_checked ?? null,

        /**
         * Sets the files marked as looking good to `paths`, and, when
         * `checked` is given, keeps it as the last review's commit and the
         * head the marks were checked at.
         */
        setApproved: async ({
            paths,
            checked = null,
        }: {
            paths: string[]
            checked?: { record_commit: string; head_sha: string } | null
        }) => {
            const same =
                paths.length === drafts.approved_files.length &&
                paths.every((path) => drafts.approved_files.includes(path))
            const kept =
                checked === null ||
                (checked.record_commit ===
                    drafts.approved_checked?.record_commit &&
                    checked.head_sha === drafts.approved_checked.head_sha)
            if (same && kept) return
            await update((now) => ({
                ...now,
                approved_files: paths,
                ...(checked === null ? {} : { approved_checked: checked }),
            }))
        },

        /** Clears the comments `ids` once a review took them. */
        clearSent: async ({ ids }: { ids: string[] }) => {
            await update((now) => ({
                ...now,
                comments: now.comments.filter(({ id }) => !ids.includes(id)),
            }))
            await showThreads()
            await onDraftsChanged()
        },

        /** A comment typed in VS Code's comment box on `uri`. */
        draftAdded: async ({
            uri,
            start_line,
            end_line,
            body,
        }: {
            uri: string
            start_line: number
            end_line: number
            body: string
        }) => {
            const document = documentOf({ checkout, uri })
            if (document === null) {
                await error(
                    `Luca Walk keeps comments on the files of #${ref.number} only.`
                )
                return
            }
            await keep({
                kind: 'line',
                path: document.path,
                side: document.side,
                start_line: Math.min(start_line, end_line),
                end_line: Math.max(start_line, end_line),
                body,
            })
        },

        draftEdited: async ({
            draft_id,
            body,
        }: {
            draft_id: string
            body: string
        }) => {
            await update((now) => ({
                ...now,
                // An edit is the owner checking the draft where it is
                // shown now, so it is kept at this head.
                comments: now.comments.map((comment) =>
                    comment.id === draft_id
                        ? {
                              ...comment,
                              body,
                              commit: head_sha ?? comment.commit,
                          }
                        : comment
                ),
            }))
            await showThreads()
            await onDraftsChanged()
        },

        draftDeleted: async ({ draft_id }: { draft_id: string }) => {
            await update((now) => ({
                ...now,
                comments: now.comments.filter(({ id }) => id !== draft_id),
            }))
            await showThreads()
            await onDraftsChanged()
        },

        /** A range comment holding the selected lines as a suggested change. */
        suggestChange: async () => {
            const open = await openFile()
            if (open === null) return
            if (open.side === 'base') {
                await error('Suggestions go on the new side of the diff.')
                return
            }
            const start_line = Math.min(
                open.editor.start_line,
                open.editor.end_line
            )
            const end_line = Math.max(
                open.editor.start_line,
                open.editor.end_line
            )
            // The file as the checkout's commit holds it, as GitHub shows
            // it: a symlink reads as its target's name, never the file it
            // points at, which may be outside the checkout.
            const shown = await git({
                args: ['show', `HEAD:${open.path}`],
                cwd: checkout,
            })
            const text = shown.ok ? shown.stdout : ''
            const lines = text.split('\n').slice(start_line - 1, end_line)
            await keep({
                kind: 'line',
                path: open.path,
                side: 'head',
                start_line,
                end_line,
                body: [`${FENCE}suggestion`, ...lines, FENCE].join('\n'),
            })
        },

        commentOnFile: async () => {
            const open = await openFile()
            if (open === null) return
            const body = await ask(`Comment on ${open.path}`)
            if (body === null) return
            await keep({
                kind: 'file',
                path: open.path,
                side: null,
                start_line: null,
                end_line: null,
                body,
            })
        },

        /**
         * A line draft on the selected lines, or on the cursor's line with
         * no selection, asked in an input box; on either side of the diff.
         */
        commentOnLines: async () => {
            const open = await openFile()
            if (open === null) return
            const { start_line, end_line } = open.editor.has_selection
                ? orderedLines({ editor: open.editor })
                : {
                      start_line: open.editor.start_line,
                      end_line: open.editor.start_line,
                  }
            const body = await ask(
                `Comment on ${linesText({ start_line, end_line })} of ${open.path}`
            )
            if (body === null) return
            await keep({
                kind: 'line',
                path: open.path,
                side: open.side,
                start_line,
                end_line,
                body,
            })
        },

        commentOnPullRequest: async () => {
            const body = await ask(`Comment on #${ref.number}`)
            if (body === null) return
            await keep({
                kind: 'pull_request',
                path: null,
                side: null,
                start_line: null,
                end_line: null,
                body,
            })
        },

        /** Marks the open file as looking good, or clears the mark. */
        toggleLooksGood: async () => {
            const open = await openFile()
            if (open === null) return
            await update((now) => ({
                ...now,
                approved_files: now.approved_files.includes(open.path)
                    ? now.approved_files.filter((path) => path !== open.path)
                    : [...now.approved_files, open.path],
            }))
            await onApprovedChanged()
        },

        /**
         * Marks every file in `paths` as looking good, never clearing
         * existing marks. Saves and calls `onApprovedChanged` once only
         * when at least one path was not already marked.
         */
        markLooksGood: async ({
            paths,
        }: {
            paths: string[]
        }): Promise<{ changed: boolean }> => {
            const missing = [...new Set(paths)].filter(
                (path) => !drafts.approved_files.includes(path)
            )
            if (missing.length === 0) return { changed: false }
            await update((now) => ({
                ...now,
                approved_files: [
                    ...now.approved_files,
                    ...missing.filter(
                        (path) => !now.approved_files.includes(path)
                    ),
                ],
            }))
            await onApprovedChanged()
            return { changed: true }
        },

        /**
         * Clears the "looks good" mark of every file in `paths`, the mirror
         * of `markLooksGood`. Saves and calls `onApprovedChanged` once only
         * when at least one path was marked.
         */
        clearLooksGood: async ({
            paths,
        }: {
            paths: string[]
        }): Promise<{ changed: boolean }> => {
            const marked = new Set(
                paths.filter((path) => drafts.approved_files.includes(path))
            )
            if (marked.size === 0) return { changed: false }
            await update((now) => ({
                ...now,
                approved_files: now.approved_files.filter(
                    (path) => !marked.has(path)
                ),
            }))
            await onApprovedChanged()
            return { changed: true }
        },
    }
}

export type Feedback = Awaited<ReturnType<typeof createFeedback>>
