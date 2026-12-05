import { usePageModel } from '@alecsibilia/ui-kit/view'

import { characterPage } from '../page-models/character.page-model.ts'
import { CharacterBadge } from '../views/character-panels.tsx'

/** Island: the header's character badge (same character query as the panel: one read). */
export default function CharacterBadgeIsland() {
    const [source] = usePageModel(characterPage)
    return <CharacterBadge characterId={source().characterId} />
}
