import { CodeEditorSurface } from '@alecsibilia/ui-kit/elements/editor'
import type { IslandComponentProps } from '@alecsibilia/ui-kit/view'

import type { ArchitectureMsg } from '../models/architecture.model.ts'

/** JSON-only props: the current snippet and its draft. */
export interface CodeEditorIslandProps {
    readonly snippetId: string
    readonly filename: string
    readonly startLine: number
    /** The server's original code (to tell an edit from a revert). */
    readonly originalCode: string
    /** The draft shown in the editor. */
    readonly value: string
    readonly modified: boolean
    readonly feedbackCount: number
}

/**
 * Lazy client-only island that dynamically brings in CodeMirror 6 via
 * `@alecsibilia/ui-kit/elements/editor` ONLY when a snippet becomes visible on `/architecture`.
 * Zero bytes of CodeMirror are loaded on the `/` Live Demo route. The island
 * stays mounted while the user steps between snippets; the surface rebuilds
 * its editor when the snippet id changes.
 *
 * Talks back only with Messages: `props.send` (from the kit) forwards them
 * to the host page's architecture model.
 */
export default function CodeEditorIsland(
    props: IslandComponentProps<CodeEditorIslandProps, ArchitectureMsg>
) {
    return (
        <CodeEditorSurface
            snippetId={props.snippetId}
            filename={props.filename}
            startLine={props.startLine}
            value={props.value}
            modified={props.modified}
            feedbackCount={props.feedbackCount}
            onChange={(next) =>
                props.send({
                    _tag: 'SnippetEdited',
                    snippetId: props.snippetId,
                    code: next,
                    originalCode: props.originalCode,
                })
            }
            onReset={() =>
                props.send({ _tag: 'SnippetReset', snippetId: props.snippetId })
            }
        />
    )
}
