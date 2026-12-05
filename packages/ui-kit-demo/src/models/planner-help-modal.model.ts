import { matchTag } from '@alecsibilia/ui-kit/logic'

export const Modal = {
    Closed: 'Closed',
    Open: 'Open',
} as const

export type Modal = (typeof Modal)[keyof typeof Modal]

export type HelpModalMsg =
    | { readonly _tag: 'Opened' }
    | { readonly _tag: 'Closed' }

/** Is the help dialog open? (Selector for `<Dialog open>`.) */
export function isHelpOpen(state: Modal): boolean {
    return state === Modal.Open
}

export function updateHelpModal(_state: Modal, msg: HelpModalMsg): Modal {
    return matchTag(msg, {
        Opened: () => Modal.Open,
        Closed: () => Modal.Closed,
    })
}
