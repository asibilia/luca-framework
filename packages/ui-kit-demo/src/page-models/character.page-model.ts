import { definePageModel } from '@alecsibilia/ui-kit/logic'

import {
    initialCharacterSource,
    updateCharacterSource,
} from '../models/character-source.model.ts'

/**
 * Which character `/` reads, shared by three islands: the header badge, the
 * Break / Fix control and the Character Overview panel. One instance per
 * page: Break in the control island re-keys the badge's and the panel's
 * `<Query>` in place (Way 1: one shared read).
 */
export const characterPage = definePageModel({
    name: 'character',
    init: initialCharacterSource,
    update: updateCharacterSource,
})
