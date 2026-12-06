import {
    agentActions,
    matchTag,
    refetch,
    type RefetchCommand,
} from '@alecsibilia/ui-kit/logic'

import type { plannerQueries } from '../queries/planner.queries.ts'

export const TelemetryMode = {
    Normal: 'Normal',
    SimulatedError: 'SimulatedError',
} as const

export type TelemetryMode = (typeof TelemetryMode)[keyof typeof TelemetryMode]

/** What the telemetry `<Query>` asks for. Refetching is a kit Command, not a counter. */
export interface TelemetryRequestModel {
    readonly mode: TelemetryMode
}

export type TelemetryRequestMsg =
    | { readonly _tag: 'RefreshRequested' }
    | { readonly _tag: 'ErrorSimulated' }
    | { readonly _tag: 'RetryRequested' }

/** Telemetry only ever asks the kit to refetch its query. */
export type TelemetryCommand = RefetchCommand

export const initialTelemetryRequestModel: TelemetryRequestModel = {
    mode: TelemetryMode.Normal,
}

const plannerRefetch = refetch<typeof plannerQueries>('planner')

/**
 * Switching mode changes the `<Query>` input (a new read by itself); asking
 * again for the same mode is a `Refetch` of the sim stats query.
 */
function requestMode(
    model: TelemetryRequestModel,
    mode: TelemetryMode
): readonly [TelemetryRequestModel, readonly TelemetryCommand[]] {
    if (model.mode !== mode) return [{ mode }, []]
    return [
        model,
        [
            plannerRefetch({
                name: 'simStats',
                input: {
                    simulate_overload: mode === TelemetryMode.SimulatedError,
                },
            }),
        ],
    ]
}

export function updateTelemetryRequest(
    model: TelemetryRequestModel,
    msg: TelemetryRequestMsg
): readonly [TelemetryRequestModel, readonly TelemetryCommand[]] {
    return matchTag(msg, {
        RefreshRequested: () => requestMode(model, TelemetryMode.Normal),
        RetryRequested: () => requestMode(model, TelemetryMode.Normal),
        ErrorSimulated: () => requestMode(model, TelemetryMode.SimulatedError),
    })
}

/** The sim stats `<Query>` input for this model. */
export function telemetryInput(model: TelemetryRequestModel): {
    readonly simulate_overload: boolean
} {
    return { simulate_overload: isSimulatingError(model) }
}

/** Status badge of the telemetry card (refreshing vs. last streamed run). */
export function telemetryStatusBadge(
    isPending: boolean,
    stats: { readonly latency_ms: number; readonly run_number: number }
): { readonly label: string; readonly tone: 'warning' | 'success' } {
    return isPending
        ? { label: 'Refreshing...', tone: 'warning' }
        : {
              label: `Read in ${stats.latency_ms}ms · Run #${stats.run_number}`,
              tone: 'success',
          }
}

export function isSimulatingError(model: TelemetryRequestModel): boolean {
    return model.mode === TelemetryMode.SimulatedError
}

/** Label of an error view's retry button: "Retrying..." while the refetch runs. */
export function retryButtonLabel(isPending: boolean, idle: string): string {
    return isPending ? 'Retrying...' : idle
}

/** What an in-browser agent may do here (draft, behind the site's agent flag): re-sample. */
export const telemetryAgent = agentActions<TelemetryRequestMsg, undefined>()({
    refresh: {
        description:
            'Take a fresh sim telemetry sample (iterations per second, queue depth, p95 latency).',
        effect: 'read',
        input: {},
        toMessage: () => ({ _tag: 'RefreshRequested' }),
    },
})
