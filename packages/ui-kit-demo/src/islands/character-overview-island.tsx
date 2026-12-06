import { usePageModel } from '@alecsibilia/ui-kit/view'

import { characterPage } from '../page-models/character.page-model.ts'
import { CharacterOverviewPanel } from '../views/character-panels.tsx'

/** Island: the Character Overview panel (its own `<Query>` and error views). */
export default function CharacterOverviewIsland() {
    const [source, send] = usePageModel(characterPage)
    return <CharacterOverviewPanel source={source()} send={send} />
}
