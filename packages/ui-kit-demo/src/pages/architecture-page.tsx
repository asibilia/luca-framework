import { Island } from '@alecsibilia/ui-kit/view'

import { islands } from '../islands.ts'

/**
 * `/architecture` (prerendered at build time; a lazy route chunk): static
 * HTML around one island, the review workbench (a stepped editor with
 * local drafts, CodeMirror and a feedback mutation).
 */
export function ArchitecturePage() {
    return <Island of={islands.architecture} props={{}} />
}

export default ArchitecturePage
