/**
 * `@alecsibilia/ui-kit/elements/editor`: browser-only CodeMirror 6 and Yjs
 * editor surfaces (`CodeEditorSurface`, `CollabTextSurface`, `CollabText`).
 *
 * Loaded only inside lazy client `<Island>` chunks (`*-island.lazy.tsx`).
 * Requires the optional CodeMirror and Yjs peer dependencies.
 */
export {
    CodeEditorSurface,
    type CodeEditorSurfaceProps,
} from './code-editor.tsx'
export {
    CollabTextSurface,
    type CollabTextSurfaceProps,
} from './collab-text-surface.tsx'
export {
    CollabText,
    collabStatusOf,
    type CollabStatus,
    type CollabStatusChanged,
    type CollabTextProps,
} from './collab-text.tsx'
