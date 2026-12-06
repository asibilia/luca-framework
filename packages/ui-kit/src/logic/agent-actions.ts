/**
 * Agent actions (draft, behind the site's `agents` flag): the Messages a
 * page lets an in-browser agent send, declared as data next to the model,
 * with an input schema the kit can both publish (JSON Schema) and check
 * (a small validator, no Effect in the browser).
 *
 * An agent action is not a new endpoint. It builds an ordinary Message
 * and the kit calls the panel's own `send`, so an agent acts with exactly
 * the user's permissions, through `update`, Commands and mutations;
 * mutations still decode their input on the server. Messages that report
 * results (`SaveFinished`, query outcomes) can't be sent by an agent: only
 * actions listed here exist.
 *
 * Pure and import-free (models may import it: `@alecsibilia/ui-kit/logic`).
 *
 * @example
 * ```ts
 * // planner.agent.ts
 * export const plannerAgent = agentActions<PlanMessage, GearPlan>()({
 *   equipItem: {
 *     description: "Equip an item in one gear slot of the shown plan (autosaves).",
 *     effect: "write",
 *     input: { slot: agentField.oneOf({ values: GEAR_SLOTS, description: "Gear slot" }), itemId: agentField.oneOf({ values: ITEM_IDS, description: "Item id" }) },
 *     toMessage: (input, plan) => ({ _tag: "SlotEquipped", slot: input.slot, itemId: input.itemId, base: planBase(plan) }),
 *   },
 * });
 * ```
 */

/** A string from a fixed set. */
export interface AgentOneOf<V extends string = string> {
    readonly kind: 'oneOf'
    readonly values: readonly V[]
    readonly description: string
}

/** Non-empty free text up to `maxLength`. */
export interface AgentText {
    readonly kind: 'text'
    readonly maxLength: number
    readonly description: string
}

/** An integer in `[min, max]`. */
export interface AgentInt {
    readonly kind: 'int'
    readonly min: number
    readonly max: number
    readonly description: string
}

export type AgentField = AgentOneOf | AgentText | AgentInt

/** An action's input fields, by name (all required). */
export type AgentInputSpec = { readonly [name: string]: AgentField }

/** The decoded input of a spec. */
export type AgentInputOf<S extends AgentInputSpec> = {
    readonly [K in keyof S]: S[K] extends AgentOneOf<infer V>
        ? V
        : S[K] extends AgentText
          ? string
          : number
}

/** Builders for action input fields (plain data). */
export const agentField = {
    oneOf: <const V extends string>({
        values,
        description,
    }: {
        readonly values: readonly V[]
        readonly description: string
    }): AgentOneOf<V> => ({
        kind: 'oneOf',
        values,
        description,
    }),
    text: ({
        description,
        maxLength = 200,
    }: {
        readonly description: string
        readonly maxLength?: number
    }): AgentText => ({
        kind: 'text',
        maxLength,
        description,
    }),
    int: ({
        description,
        min = 0,
        max = Number.MAX_SAFE_INTEGER,
    }: {
        readonly description: string
        readonly min?: number
        readonly max?: number
    }): AgentInt => ({
        kind: 'int',
        min,
        max,
        description,
    }),
} as const

/**
 * What an action does, for agents and browsers deciding whether to ask the
 * user first (WebMCP `readOnlyHint` / `consequentialHint`):
 * `read` changes nothing durable (refresh a panel), `ui` changes only what
 * the page shows, `write` changes server data (through a mutation).
 */
export type AgentEffect = 'read' | 'ui' | 'write'

/** One action: a description for the model, its input, and the Message it sends. */
export interface AgentActionSpec<
    Msg,
    Ctx,
    S extends AgentInputSpec = AgentInputSpec,
> {
    readonly description: string
    readonly effect: AgentEffect
    readonly input: S
    /** Builds the Message from the checked input and the panel's current context (its query value). */
    readonly toMessage: (input: AgentInputOf<S>, context: Ctx) => Msg
}

/** A panel's actions, by name. */
export type AgentActions<Msg, Ctx> = {
    readonly [name: string]: AgentActionSpec<Msg, Ctx, any>
}

/**
 * Declares a panel's actions with their input types checked against
 * `toMessage` (curried so `Msg` and `Ctx` are given and the specs inferred).
 */
export function agentActions<Msg, Ctx = undefined>() {
    return <
        const S extends { readonly [name: string]: AgentInputSpec },
    >(actions: {
        readonly [K in keyof S]: AgentActionSpec<Msg, Ctx, S[K]>
    }): { readonly [K in keyof S]: AgentActionSpec<Msg, Ctx, S[K]> } => actions
}

/** A JSON Schema object (draft 2020-12 subset). */
export type JsonSchema = { readonly [key: string]: unknown }

/** JSON Schema for an action's input (what WebMCP `inputSchema` and the page manifest carry). */
export function inputJsonSchema(input: AgentInputSpec): JsonSchema {
    const properties: Record<string, JsonSchema> = {}
    for (const [name, field] of Object.entries(input)) {
        properties[name] =
            field.kind === 'oneOf'
                ? {
                      type: 'string',
                      enum: field.values,
                      description: field.description,
                  }
                : field.kind === 'text'
                  ? {
                        type: 'string',
                        minLength: 1,
                        maxLength: field.maxLength,
                        description: field.description,
                    }
                  : {
                        type: 'integer',
                        minimum: field.min,
                        maximum: field.max,
                        description: field.description,
                    }
    }
    return {
        type: 'object',
        properties,
        required: Object.keys(input),
        additionalProperties: false,
    }
}

/** The outcome of checking an agent's input. */
export type AgentInputCheck<T> =
    | { readonly _tag: 'Valid'; readonly input: T }
    | { readonly _tag: 'Invalid'; readonly problems: readonly string[] }

/**
 * Checks untrusted input against a spec: an object with exactly the spec's
 * fields, each of the right kind and range. Nothing is coerced.
 */
export function checkAgentInput<S extends AgentInputSpec>({
    spec,
    raw,
}: {
    readonly spec: S
    readonly raw: unknown
}): AgentInputCheck<AgentInputOf<S>> {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        return { _tag: 'Invalid', problems: ['input must be an object'] }
    }
    const value = raw as Readonly<Record<string, unknown>>
    const problems: string[] = []
    for (const key of Object.keys(value))
        if (!(key in spec)) problems.push(`unknown field \`${key}\``)
    for (const [name, field] of Object.entries(spec)) {
        const v = value[name]
        if (field.kind === 'oneOf') {
            if (
                typeof v !== 'string' ||
                !(field.values as readonly string[]).includes(v)
            ) {
                problems.push(
                    `\`${name}\` must be one of ${field.values.join(', ')}`
                )
            }
        } else if (field.kind === 'text') {
            if (
                typeof v !== 'string' ||
                v.length === 0 ||
                v.length > field.maxLength
            ) {
                problems.push(
                    `\`${name}\` must be text of 1 to ${field.maxLength} characters`
                )
            }
        } else if (
            typeof v !== 'number' ||
            !Number.isSafeInteger(v) ||
            v < field.min ||
            v > field.max
        ) {
            problems.push(
                `\`${name}\` must be an integer in [${field.min}, ${field.max}]`
            )
        }
    }
    return problems.length > 0
        ? { _tag: 'Invalid', problems }
        : { _tag: 'Valid', input: value as AgentInputOf<S> }
}

/** One action as published to agents (page manifest and WebMCP tool). */
export interface AgentToolDescriptor {
    /** `<panel>.<action>` (`planner.equipItem`). */
    readonly name: string
    readonly description: string
    readonly effect: AgentEffect
    readonly inputSchema: JsonSchema
}

/** The manifest of one panel's actions. */
export function agentToolDescriptors<Msg, Ctx>({
    panel,
    actions,
}: {
    readonly panel: string
    readonly actions: AgentActions<Msg, Ctx>
}): AgentToolDescriptor[] {
    return Object.entries(actions).map(([name, spec]) => ({
        name: `${panel}.${name}`,
        description: spec.description,
        effect: spec.effect,
        inputSchema: inputJsonSchema(spec.input),
    }))
}

/** The `type` of the in-page manifest data block (`<script type=... data-agent-panel>`). */
export const AGENT_MANIFEST_TYPE = 'application/vnd.our.agent-actions+json'

/** What calling an action returns to the agent. */
export type AgentCallResult =
    | { readonly _tag: 'Sent'; readonly message: string }
    | { readonly _tag: 'Rejected'; readonly problems: readonly string[] }

/**
 * Runs one action for an agent: checks the input, builds the Message from
 * the panel's current context and sends it. The kit's surface and tests
 * share it.
 */
export function runAgentAction<Msg, Ctx, S extends AgentInputSpec>({
    spec,
    raw,
    context,
    send,
}: {
    readonly spec: AgentActionSpec<Msg, Ctx, S>
    readonly raw: unknown
    readonly context: Ctx
    readonly send: (msg: Msg) => void
}): AgentCallResult {
    const checked = checkAgentInput({ spec: spec.input, raw })
    if (checked._tag === 'Invalid')
        return { _tag: 'Rejected', problems: checked.problems }
    const msg = spec.toMessage(checked.input, context)
    send(msg)
    const tag = (msg as { readonly _tag?: unknown })._tag
    return { _tag: 'Sent', message: typeof tag === 'string' ? tag : 'Message' }
}
