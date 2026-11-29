import type { DraftComment } from './drafts-file'
import type { LineCounts } from './load-pull-request'
import { stopLooksGood } from './stop-actions'
import type { WalkState } from './walk-place'

import type {
    StoryNoiseKind,
    StoryStop,
} from '../../engine/src/story/story-parts'
import type { Story } from '../../engine/src/story/story-schema'

/**
 * Pure, HTML-free model, walk-state derivation, formatting, and noise
 * classification shared by the flow Map panel's header and body (#776).
 */

export type MapStopState = 'done' | 'current' | 'left' | 'unchanged'
export type MapWalkState = Omit<WalkState, 'stop_ids'>
export type MapLink = Story['map']['links'][number]

export type ResolvedLink = {
    link: MapLink
    lit_stop_ids: string[]
    from_first: string | null
    to_first: string | null
    outside: boolean
    on_canvas: boolean
}

/**
 * A stop's looks-good, drafts and Walked status (#807, section 2): the one
 * rule the cards, side panels, action bar, strip and legend read.
 */
export type StopStatus = {
    /** The stop has a file, and every one of its files looks good. */
    looks_good: boolean
    /** Line and file drafts on files whose first stop this is. */
    draft_count: number
    /** Done, and neither looks good nor has drafts: the `Walked` pill. */
    walked: boolean
}

export type MapModel = {
    has_line_counts: boolean
    all_walked: boolean
    effective_current_id: string | null
    to_walk_stops: StoryStop[]
    done_to_walk: number
    left_stops: StoryStop[]
    stop_states: Map<string, MapStopState>
    stop_lines: Map<string, number>
    max_lines: number
    first_stop_by_path: Map<string, string>
    noise_by_path: Map<string, StoryNoiseKind | null>
    stop_by_change_id: Map<string, { stop: StoryStop; index: number }>
    resolved_links: ResolvedLink[]
    stop_status: Map<string, StopStatus>
}

const NO_STATUS: StopStatus = {
    looks_good: false,
    draft_count: 0,
    walked: false,
}

const NUMBER_FORMAT = new Intl.NumberFormat('en-US')

const LOCKFILE_NAMES = new Set([
    'bun.lock',
    'bun.lockb',
    'package-lock.json',
    'yarn.lock',
    'pnpm-lock.yaml',
    'Cargo.lock',
    'poetry.lock',
    'Gemfile.lock',
    'go.sum',
])

/** Formats an integer with en-US grouping (e.g. 6,153). */
export const formatNumber = ({ value }: { value: number }): string =>
    NUMBER_FORMAT.format(value)

/** Picks the singular or plural word for `count`. */
export const plural = ({
    count,
    one,
    many,
}: {
    count: number
    one: string
    many: string
}): string => (count === 1 ? one : many)

/**
 * A count and its word, with en-US grouping and the singular for 1.
 *
 * @example
 * countText({ count: 6153, one: 'line', many: 'lines' }) // '6,153 lines'
 * countText({ count: 1, one: 'file looks good', many: 'files look good' }) // '1 file looks good'
 */
export const countText = ({
    count,
    one,
    many,
}: {
    count: number
    one: string
    many: string
}): string =>
    `${formatNumber({ value: count })} ${plural({ count, one, many })}`

/**
 * A link as one line.
 *
 * @example
 * linkLine({ link }) // 'src/a.ts calls src/b.ts - on every ticket'
 */
export const linkLine = ({ link }: { link: MapLink }): string => {
    const line = `${link.from_path} ${link.kind} ${link.to_path}`
    return link.note === null ? line : `${line} - ${link.note}`
}

/** Noise kind for a map file, falling back to known lockfile names for old stories. */
export const noiseKindOf = ({
    file,
}: {
    file: Story['map']['files'][number]
}): StoryNoiseKind | null => {
    if (file.noise != null) return file.noise
    const name = file.path.split('/').at(-1) ?? file.path
    return LOCKFILE_NAMES.has(name) ? 'lockfile' : null
}

/** Unique file paths changed in `stop`, in first-seen order. */
export const stopFilesOf = ({ stop }: { stop: StoryStop }): string[] => [
    ...new Set(stop.changes.map(({ path }) => path)),
]

/** True when at least one stop is to walk and every stop to walk is done. */
export const isAllWalked = ({ state }: { state: MapWalkState }): boolean => {
    if (state.to_walk_stop_ids.length === 0) return false
    const done = new Set(state.done_stop_ids)
    return state.to_walk_stop_ids.every((id) => done.has(id))
}

/**
 * The walk's progress label, shared by the status bar and the map's action
 * bar. `All M stops walked` counts the stops to walk; `Stop N of M` and
 * `Walk: M stops` count every stop in `stop_ids`.
 *
 * @example
 * progressText({ state, stop_ids }) // 'Stop 3 of 24'
 */
export const progressText = ({
    state,
    stop_ids,
}: {
    state: MapWalkState
    stop_ids: string[]
}): string => {
    const stopsText = ({ count }: { count: number }) =>
        `${count} ${plural({ count, one: 'stop', many: 'stops' })}`
    if (state.to_walk_stop_ids.length === 0) return 'Nothing new to walk'
    if (isAllWalked({ state })) {
        return `All ${stopsText({ count: state.to_walk_stop_ids.length })} walked`
    }
    const at =
        state.current_stop_id === null
            ? -1
            : stop_ids.indexOf(state.current_stop_id)
    if (at !== -1) return `Stop ${at + 1} of ${stop_ids.length}`
    return `Walk: ${stopsText({ count: stop_ids.length })}`
}

const computeStopStates = ({
    story,
    state,
    to_walk,
    no_current,
}: {
    story: Story
    state: MapWalkState
    to_walk: Set<string>
    no_current: boolean
}): Map<string, MapStopState> => {
    const done = new Set(state.done_stop_ids)
    const states = new Map<string, MapStopState>()
    for (const stop of story.stops) {
        if (!no_current && state.current_stop_id === stop.id) {
            states.set(stop.id, 'current')
        } else if (done.has(stop.id)) {
            states.set(stop.id, 'done')
        } else if (!to_walk.has(stop.id)) {
            states.set(stop.id, 'unchanged')
        } else {
            states.set(stop.id, 'left')
        }
    }
    return states
}

const computeStopStatus = ({
    story,
    stop_states,
    first_stop_by_path,
    approved_files,
    drafts,
}: {
    story: Story
    stop_states: Map<string, MapStopState>
    first_stop_by_path: Map<string, string>
    approved_files: string[]
    drafts: DraftComment[]
}): Map<string, StopStatus> => {
    const statuses = new Map<string, StopStatus>()
    for (const stop of story.stops) {
        const files = stopFilesOf({ stop })
        const first_files = new Set(
            files.filter((path) => first_stop_by_path.get(path) === stop.id)
        )
        const draft_count = drafts.filter(
            (draft) => draft.path !== null && first_files.has(draft.path)
        ).length
        const looks_good = stopLooksGood({ paths: files, approved_files })
        statuses.set(stop.id, {
            looks_good,
            draft_count,
            walked:
                stop_states.get(stop.id) === 'done' &&
                !looks_good &&
                draft_count === 0,
        })
    }
    return statuses
}

/** The status of the stop `stop_id` in `model`: nothing set for a stop not in the story. */
export const stopStatusOf = ({
    model,
    stop_id,
}: {
    model: MapModel
    stop_id: string
}): StopStatus => model.stop_status.get(stop_id) ?? NO_STATUS

/** Precomputes walk progress, line counts, states, stop statuses, noise kinds, and link endpoints for `story`. */
export const buildMapModel = ({
    story,
    line_counts,
    state,
    approved_files,
    drafts,
}: {
    story: Story
    line_counts: LineCounts | null
    state: MapWalkState
    approved_files: string[]
    drafts: DraftComment[]
}): MapModel => {
    const all_walked = isAllWalked({ state })
    const to_walk = new Set(state.to_walk_stop_ids)
    const to_walk_stops = story.stops.filter((stop) => to_walk.has(stop.id))
    const no_current = all_walked || to_walk_stops.length === 0
    const effective_current_id = no_current ? null : state.current_stop_id
    const stop_states = computeStopStates({ story, state, to_walk, no_current })
    const done_to_walk = to_walk_stops.filter(
        (stop) => stop_states.get(stop.id) === 'done'
    ).length
    const left_stops = to_walk_stops.filter(
        (stop) => stop_states.get(stop.id) !== 'done'
    )

    const noise_by_path = new Map<string, StoryNoiseKind | null>()
    for (const file of story.map.files) {
        noise_by_path.set(file.path, noiseKindOf({ file }))
    }

    const first_stop_by_path = new Map<string, string>()
    const stops_by_path = new Map<string, string[]>()
    const stop_by_change_id = new Map<
        string,
        { stop: StoryStop; index: number }
    >()
    story.stops.forEach((stop, index) => {
        for (const change of stop.changes) {
            stop_by_change_id.set(change.id, { stop, index })
            if (!first_stop_by_path.has(change.path)) {
                first_stop_by_path.set(change.path, stop.id)
            }
            const list = stops_by_path.get(change.path) ?? []
            if (!list.includes(stop.id)) list.push(stop.id)
            stops_by_path.set(change.path, list)
        }
    })

    const stop_lines = new Map<string, number>()
    let max_lines = 0
    for (const stop of story.stops) {
        let lines = 0
        if (line_counts !== null) {
            for (const path of stopFilesOf({ stop })) {
                if (first_stop_by_path.get(path) !== stop.id) continue
                if ((noise_by_path.get(path) ?? null) !== null) continue
                lines += line_counts[path]?.added ?? 0
            }
        }
        stop_lines.set(stop.id, lines)
        if (lines > max_lines) max_lines = lines
    }

    const stop_order = new Map<string, number>()
    story.stops.forEach((stop, index) => stop_order.set(stop.id, index))

    const resolved_links: ResolvedLink[] = story.map.links.map((link) => {
        const from_stops = stops_by_path.get(link.from_path) ?? []
        const to_stops = stops_by_path.get(link.to_path) ?? []
        const lit_stop_ids = [
            ...new Set([...from_stops, ...to_stops]),
        ].toSorted(
            (a, b) => (stop_order.get(a) ?? 0) - (stop_order.get(b) ?? 0)
        )
        const from_first = first_stop_by_path.get(link.from_path) ?? null
        const to_first = first_stop_by_path.get(link.to_path) ?? null
        const outside = from_first === null || to_first === null
        const same_box = from_first !== null && from_first === to_first
        return {
            link,
            lit_stop_ids,
            from_first,
            to_first,
            outside,
            on_canvas: !outside && !same_box,
        }
    })

    return {
        has_line_counts: line_counts !== null,
        all_walked,
        effective_current_id,
        to_walk_stops,
        done_to_walk,
        left_stops,
        stop_states,
        stop_lines,
        max_lines,
        first_stop_by_path,
        noise_by_path,
        stop_by_change_id,
        resolved_links,
        stop_status: computeStopStatus({
            story,
            stop_states,
            first_stop_by_path,
            approved_files,
            drafts,
        }),
    }
}
