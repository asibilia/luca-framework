import { matchTag } from '@alecsibilia/ui-kit/logic'
import type { CodeLogEntry } from '@alecsibilia/ui-kit/ui'

export const TracePanelMode = {
    Expanded: 'Expanded',
    Collapsed: 'Collapsed',
} as const

export type TracePanelMode =
    (typeof TracePanelMode)[keyof typeof TracePanelMode]

export interface TraceModel {
    readonly panelMode: TracePanelMode
    readonly nextId: number
    readonly entries: readonly CodeLogEntry[]
}

export type TraceMsg =
    | {
          readonly _tag: 'Recorded'
          readonly message: string
          readonly commands: readonly string[]
          readonly time: string
      }
    | { readonly _tag: 'Cleared' }
    | { readonly _tag: 'PanelToggled' }

export const initialTraceModel: TraceModel = {
    panelMode: TracePanelMode.Expanded,
    nextId: 1,
    entries: [],
}

export function updateTrace(model: TraceModel, msg: TraceMsg): TraceModel {
    return matchTag(msg, {
        Recorded: (recorded) => {
            const nextEntry: CodeLogEntry = {
                id: model.nextId,
                time: recorded.time,
                message: recorded.message,
                commands: recorded.commands,
            }
            return {
                ...model,
                nextId: model.nextId + 1,
                entries: [nextEntry, ...model.entries].slice(0, 24),
            }
        },
        Cleared: () => ({ ...model, entries: [] }),
        PanelToggled: () => ({
            ...model,
            panelMode:
                model.panelMode === TracePanelMode.Expanded
                    ? TracePanelMode.Collapsed
                    : TracePanelMode.Expanded,
        }),
    })
}

/** Label of the trace panel's expand/collapse toggle. */
export function traceToggleLabel(model: TraceModel): string {
    return model.panelMode === TracePanelMode.Expanded ? 'Collapse' : 'Expand'
}

export function isTraceExpanded(model: TraceModel): boolean {
    return model.panelMode === TracePanelMode.Expanded
}

/** The trace panel's mode as a tagged value for `<Match>`. */
export type TracePanelView =
    | { readonly _tag: typeof TracePanelMode.Expanded }
    | { readonly _tag: typeof TracePanelMode.Collapsed }

export function tracePanelView(model: TraceModel): TracePanelView {
    return model.panelMode === TracePanelMode.Expanded
        ? { _tag: TracePanelMode.Expanded }
        : { _tag: TracePanelMode.Collapsed }
}

export function isTraceEmpty(model: TraceModel): boolean {
    return model.entries.length === 0
}

/** The trace card's event count badge. */
export function traceCountLabel(model: TraceModel): string {
    return `${model.entries.length} events`
}
