import { usePageModel } from '@alecsibilia/ui-kit/view'

import { characterPage } from '../page-models/character.page-model.ts'
import { CharacterSourceControl } from '../views/character-panels.tsx'

/** Island: Break / Fix, sending to the page's character model (the badge and panel islands follow). */
export default function CharacterControlIsland() {
    const [source, send] = usePageModel(characterPage)
    return <CharacterSourceControl source={source()} send={send} />
}
