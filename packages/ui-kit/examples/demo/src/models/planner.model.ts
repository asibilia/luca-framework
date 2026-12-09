import {
    agentActions,
    agentField,
    caughtUpWith,
    listen,
    matchTag,
    rebaseDraft,
    refetch,
    type RefetchCommand,
    type ResultValue,
    type SaveConflictError,
    type UnexpectedQueryError,
} from '@alecsibilia/ui-kit/logic'

import { formatClock } from './format.model.ts'

import {
    GEAR_CATALOG,
    GEAR_SLOTS,
    ITEM_BY_ID,
    type GearSlot,
    type SlotLoadout,
} from '../lib/gear-catalog.ts'
import type { plannerQueries } from '../queries/planner.queries.ts'
import type { GearPlan, SaveDraftError } from '../schemas/planner.schema.ts'

export type SaveState =
    | { readonly _tag: 'Clean' }
    | { readonly _tag: 'Dirty' }
    | { readonly _tag: 'SavingCurrent' }
    | { readonly _tag: 'SavingStale' }
    /**
     * A save lost a race (`SaveConflict`): the server is at `actual_version`.
     * The draft is kept; the plan query is refetched, and when it reaches
     * `actual_version` the draft is rebased on it (kit `rebaseDraft`: the
     * user's edits on top) and saved again.
     */
    | { readonly _tag: 'Rebasing'; readonly actual_version: number }

export type ToastState =
    | { readonly _tag: 'Hidden' }
    | { readonly _tag: 'Saved'; readonly message: string }
    | { readonly _tag: 'Notice'; readonly message: string }
    | { readonly _tag: 'Error'; readonly message: string }

/**
 * Whether the planner can be used. `Blocked` is entered from the outside: the
 * character query failing anywhere on the page sends `CharacterUnavailable`
 * (see `plannerListens`).
 */
export type Availability =
    | { readonly _tag: 'Available' }
    | {
          readonly _tag: 'Blocked'
          /** `_tag` of the character query failure, e.g. `"CharacterNotFound"`. */
          readonly reason: string
          readonly detail: string
          /** How many failures arrived while blocked (same-tag field updates). */
          readonly failures: number
      }

/**
 * The server's plan fields a draft is based on. Arrives as data in a
 * Message (`SlotEquipped.base`, read from the `<Query>` value with
 * `planBase`) or a mutation result: the model is never seeded from a query.
 */
export interface PlanBase {
    readonly plan_id: string
    readonly version: number
    readonly slots: SlotLoadout
    /** Epoch ms. */
    readonly saved_at: number
}

/**
 * Local edits on top of the plan query. `None`: the view shows the query's
 * plan. `Editing`: the view shows these slots for `planId` (unsaved, saving,
 * or saved and waiting for the plan query's refetch to catch up).
 */
export type Draft = { readonly _tag: 'None' } | EditingDraft

/**
 * An edit in progress: the slots on screen (`slots`) and the server's slots
 * at the draft's `version` (`baseSlots`), so a conflicted save can be
 * rebased field by field (`rebaseDraft({ base: baseSlots, mine: slots, theirs: server.slots })`).
 */
export type EditingDraft = {
    readonly _tag: 'Editing'
    readonly baseSlots: SlotLoadout
} & PlanBase

/**
 * Drafts and UI state only. The plan itself (name, slots, version, DPS) is
 * server data: the view reads it from `<Query query={plannerQueries.plan}>`
 * and the selectors below lay the draft over it.
 */
export interface PlanModel {
    readonly availability: Availability
    readonly draft: Draft
    readonly saveState: SaveState
    readonly toast: ToastState
}

export type PlanMessage =
    | {
          readonly _tag: 'SlotEquipped'
          readonly slot: GearSlot
          readonly itemId: string
          /** The plan shown when the edit was made (`planBase(plan)`). */
          readonly base: PlanBase
      }
    | {
          readonly _tag: 'SlotRemoved'
          readonly slot: GearSlot
          readonly base: PlanBase
      }
    | { readonly _tag: 'SaveRequested' }
    | { readonly _tag: 'AutosaveTriggered' }
    | {
          /** The `saveDraft` mutation's result, undecided: `update` decides. */
          readonly _tag: 'SaveFinished'
          readonly result: ResultValue<
              GearPlan,
              SaveDraftError | UnexpectedQueryError
          >
      }
    | { readonly _tag: 'ToastDismissed' }
    | {
          readonly _tag: 'CharacterUnavailable'
          readonly reason: string
          readonly detail: string
      }
    | { readonly _tag: 'CharacterAvailable' }
    | { readonly _tag: 'PlanRefetched'; readonly plan: GearPlan }

export type PlanCommand =
    | {
          readonly _tag: 'PersistDraft'
          readonly plan_id: string
          readonly version: number
          readonly slots: SlotLoadout
      }
    | { readonly _tag: 'DebounceAutosave'; readonly delayMs: number }
    | { readonly _tag: 'CancelAutosave' }
    | { readonly _tag: 'DebounceToastClear'; readonly delayMs: number }
    | { readonly _tag: 'CancelToastClear' }
    | RefetchCommand

/** `Refetch` of the plan query (kit Command), after a conflicted save. */
const refetchPlanner = refetch<typeof plannerQueries>('planner')

export const AUTOSAVE_DELAY_MS = 1500
export const TOAST_CLEAR_DELAY_MS = 3000

/** No drafts, nothing saving: the view shows the plan query as is. */
export const initialPlanModel: PlanModel = {
    availability: { _tag: 'Available' },
    draft: { _tag: 'None' },
    saveState: { _tag: 'Clean' },
    toast: { _tag: 'Hidden' },
}

/** The draft for `planId`, or `undefined` when the view should show the server plan. */
export function draftFor(
    model: PlanModel,
    planId: string
): EditingDraft | undefined {
    return model.draft._tag === 'Editing' && model.draft.plan_id === planId
        ? model.draft
        : undefined
}

function sameSlots(a: SlotLoadout, b: SlotLoadout): boolean {
    return GEAR_SLOTS.every((slot) => a[slot] === b[slot])
}

function applySlotEdit(
    model: PlanModel,
    base: PlanBase,
    edit: (slots: SlotLoadout) => SlotLoadout
): readonly [PlanModel, readonly PlanCommand[]] {
    const current = draftFor(model, base.plan_id) ?? {
        ...base,
        baseSlots: base.slots,
    }
    const slots = edit(current.slots)
    if (sameSlots(slots, current.slots)) return [model, []]
    const draft: Draft = {
        _tag: 'Editing',
        plan_id: current.plan_id,
        version: current.version,
        saved_at: current.saved_at,
        baseSlots: current.baseSlots,
        slots,
    }
    // Waiting for the newer server plan: keep editing; the rebase saves.
    if (model.saveState._tag === 'Rebasing') return [{ ...model, draft }, []]

    if (
        model.saveState._tag === 'SavingCurrent' ||
        model.saveState._tag === 'SavingStale'
    ) {
        return [{ ...model, draft, saveState: { _tag: 'SavingStale' } }, []]
    }

    return [
        { ...model, draft, saveState: { _tag: 'Dirty' } },
        [{ _tag: 'DebounceAutosave', delayMs: AUTOSAVE_DELAY_MS }],
    ]
}

function beginSave(
    model: PlanModel
): readonly [PlanModel, readonly PlanCommand[]] {
    if (model.saveState._tag !== 'Dirty' || model.draft._tag !== 'Editing')
        return [model, []]

    return [
        { ...model, saveState: { _tag: 'SavingCurrent' } },
        [
            { _tag: 'CancelAutosave' },
            {
                _tag: 'PersistDraft',
                plan_id: model.draft.plan_id,
                version: model.draft.version,
                slots: model.draft.slots,
            },
        ],
    ]
}

function saveSucceeded(
    model: PlanModel,
    saved: GearPlan
): readonly [PlanModel, readonly PlanCommand[]] {
    const { version, saved_at, dps } = saved
    // The saved revision is server data from the mutation result (a Message).
    const draft: Draft =
        model.draft._tag === 'Editing' && model.draft.plan_id === saved.plan_id
            ? { ...model.draft, version, saved_at, baseSlots: saved.slots }
            : model.draft
    if (model.saveState._tag === 'SavingStale') {
        return [
            {
                ...model,
                draft,
                saveState: { _tag: 'Dirty' },
                toast: {
                    _tag: 'Saved',
                    message: `Saved v${version} · newer edits pending autosave`,
                },
            },
            [
                { _tag: 'DebounceAutosave', delayMs: AUTOSAVE_DELAY_MS },
                { _tag: 'DebounceToastClear', delayMs: TOAST_CLEAR_DELAY_MS },
            ],
        ]
    }

    return [
        {
            ...model,
            draft,
            saveState: { _tag: 'Clean' },
            toast: {
                _tag: 'Saved',
                message: `Saved v${version} at ${formatClock(saved_at)} (${dps} DPS)`,
            },
        },
        [{ _tag: 'DebounceToastClear', delayMs: TOAST_CLEAR_DELAY_MS }],
    ]
}

function saveFailed(
    model: PlanModel,
    message: string
): readonly [PlanModel, readonly PlanCommand[]] {
    return [
        {
            ...model,
            saveState: { _tag: 'Dirty' },
            toast: { _tag: 'Error', message },
        },
        [{ _tag: 'DebounceToastClear', delayMs: TOAST_CLEAR_DELAY_MS }],
    ]
}

/**
 * The save lost a race: keep the draft, say so, refetch the plan. The
 * rebase happens when the refetched plan arrives (`PlanRefetched`).
 */
function saveConflicted(
    model: PlanModel,
    conflict: SaveConflictError & { readonly plan_id: string }
): readonly [PlanModel, readonly PlanCommand[]] {
    return [
        {
            ...model,
            saveState: {
                _tag: 'Rebasing',
                actual_version: conflict.actual_version,
            },
            toast: {
                _tag: 'Notice',
                message: `Someone saved v${conflict.actual_version} first. Your edits are kept; putting them on top of it...`,
            },
        },
        [
            { _tag: 'CancelAutosave' },
            refetchPlanner({ name: 'plan', input: conflict.plan_id }),
        ],
    ]
}

/**
 * The newer plan arrived after a conflict: the user's edits on top of it
 * (kit `rebaseDraft`), then save again. Nothing left to save when the
 * server already has them.
 */
function rebaseOnto(
    model: PlanModel,
    draft: EditingDraft,
    plan: GearPlan
): readonly [PlanModel, readonly PlanCommand[]] {
    const rebased = rebaseDraft({
        base: draft.baseSlots,
        mine: draft.slots,
        theirs: plan.slots,
    })
    if (rebased.unchanged) {
        return [
            {
                ...model,
                draft: { _tag: 'None' },
                saveState: { _tag: 'Clean' },
                toast: {
                    _tag: 'Notice',
                    message: `v${plan.version} already has your edits.`,
                },
            },
            [{ _tag: 'DebounceToastClear', delayMs: TOAST_CLEAR_DELAY_MS }],
        ]
    }
    const took = rebased.took.length
    const tookNote = took > 0 ? ` (kept ${took} newer server change(s))` : ''
    return [
        {
            ...model,
            draft: {
                _tag: 'Editing',
                plan_id: plan.plan_id,
                version: plan.version,
                saved_at: plan.saved_at,
                baseSlots: plan.slots,
                slots: rebased.merged,
            },
            saveState: { _tag: 'Dirty' },
            toast: {
                _tag: 'Notice',
                message: `Your ${rebased.kept.length} edit(s) are on top of v${plan.version}${tookNote}. Saving again...`,
            },
        },
        [
            { _tag: 'DebounceAutosave', delayMs: AUTOSAVE_DELAY_MS },
            { _tag: 'DebounceToastClear', delayMs: TOAST_CLEAR_DELAY_MS },
        ],
    ]
}

/** Every save failure, typed or thrown, becomes the toast's message. */
function saveErrorMessage(
    error: SaveDraftError | UnexpectedQueryError
): string {
    return matchTag(error, {
        PlanNotFound: (e) => e.message,
        SaveConflict: (e) => e.message,
        ValidationFailed: (e) => e.message,
        Unexpected: (e) => e.message,
    })
}

export function updatePlan(
    model: PlanModel,
    msg: PlanMessage
): readonly [PlanModel, readonly PlanCommand[]] {
    return matchTag(msg, {
        SlotEquipped: ({ slot, itemId, base }) =>
            applySlotEdit(model, base, (slots) => ({
                ...slots,
                [slot]: itemId,
            })),

        SlotRemoved: ({ slot, base }) =>
            applySlotEdit(model, base, (slots) => ({ ...slots, [slot]: null })),

        SaveRequested: () => beginSave(model),
        AutosaveTriggered: () => beginSave(model),

        SaveFinished: ({ result }) => {
            if (result._tag === 'Ok') return saveSucceeded(model, result.value)
            if (result.error._tag === 'SaveConflict')
                return saveConflicted(model, result.error)
            return saveFailed(model, saveErrorMessage(result.error))
        },

        ToastDismissed: () => {
            if (model.toast._tag === 'Hidden') return [model, []]
            return [
                { ...model, toast: { _tag: 'Hidden' } },
                [{ _tag: 'CancelToastClear' }],
            ]
        },

        CharacterUnavailable: ({ reason, detail }) => {
            const failures =
                model.availability._tag === 'Blocked'
                    ? model.availability.failures + 1
                    : 1
            return [
                {
                    ...model,
                    availability: { _tag: 'Blocked', reason, detail, failures },
                },
                [],
            ]
        },

        CharacterAvailable: () => {
            if (model.availability._tag === 'Available') return [model, []]
            return [{ ...model, availability: { _tag: 'Available' } }, []]
        },

        PlanRefetched: ({ plan }) => reconcilePlan(model, plan),
    })
}

/**
 * The plan query is server truth. A saved draft (Clean) is dropped once the
 * plan query has caught up with the revision it saved: from then on the
 * view shows the query again. Unsaved or saving drafts stay on top.
 */
function reconcilePlan(
    model: PlanModel,
    plan: GearPlan
): readonly [PlanModel, readonly PlanCommand[]] {
    const draft = draftFor(model, plan.plan_id)
    if (
        draft &&
        model.saveState._tag === 'Rebasing' &&
        caughtUpWith({ conflict: model.saveState, server: plan })
    ) {
        return rebaseOnto(model, draft, plan)
    }
    if (
        !draft ||
        model.saveState._tag !== 'Clean' ||
        plan.version < draft.version
    ) {
        return [model, []]
    }
    return [{ ...model, draft: { _tag: 'None' } }, []]
}

/**
 * Way 2: the planner reacts to the `character` registry query wherever it
 * runs on the page (Character panel, header badge), and drops a saved draft
 * once its own `plan` query (refetched by the kit after `saveDraft`
 * succeeds) has caught up. Plain data; wired by
 * `createModel({ listens: plannerListens })`, delivered client-side after
 * hydration.
 */
export const plannerListens = listen<PlanMessage, typeof plannerQueries>(
    'planner'
)({
    plan: { succeeded: (plan) => ({ _tag: 'PlanRefetched', plan }) },
    character: {
        failed: (e) => ({
            _tag: 'CharacterUnavailable',
            reason: e._tag,
            detail: e.message,
        }),
        succeeded: () => ({ _tag: 'CharacterAvailable' }),
    },
})

/** Every item id in the catalog (an agent names the item; its slot follows). */
const ITEM_IDS = GEAR_CATALOG.map((item) => item.id)

/**
 * What an in-browser agent may do in the planner (draft, behind the site's
 * agent flag; `<AgentActions panel="planner">` in the planner card). Each
 * action builds the same Message a click sends, from the plan on screen,
 * so autosave, conflicts and server validation work exactly as for a
 * person. Results (`SaveFinished`, `PlanRefetched`) are not actions.
 */
export const plannerAgent = agentActions<PlanMessage, GearPlan>()({
    equipItem: {
        description:
            'Equip a catalog item in its gear slot on the plan shown (the slot follows from the item). The planner autosaves 1.5 s after the last edit.',
        effect: 'write',
        input: {
            itemId: agentField.oneOf({
                values: ITEM_IDS,
                description: 'Catalog item id to equip',
            }),
        },
        toMessage: (input, plan) => ({
            _tag: 'SlotEquipped',
            slot: ITEM_BY_ID[input.itemId]?.slot ?? GEAR_SLOTS[0],
            itemId: input.itemId,
            base: planBase(plan),
        }),
    },
    removeItem: {
        description:
            'Empty one gear slot on the plan shown (autosaves like an edit).',
        effect: 'write',
        input: {
            slot: agentField.oneOf({
                values: GEAR_SLOTS,
                description: 'Gear slot to empty',
            }),
        },
        toMessage: (input, plan) => ({
            _tag: 'SlotRemoved',
            slot: input.slot,
            base: planBase(plan),
        }),
    },
    saveNow: {
        description:
            'Save the current draft now instead of waiting for autosave.',
        effect: 'write',
        input: {},
        toMessage: () => ({ _tag: 'SaveRequested' }),
    },
})

export * from './planner-view.model.ts'
import { planBase } from './planner-view.model.ts'
