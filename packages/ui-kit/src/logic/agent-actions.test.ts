import { describe, expect, it } from 'bun:test'

import {
    agentActions,
    agentField,
    agentToolDescriptors,
    checkAgentInput,
    inputJsonSchema,
    runAgentAction,
} from './agent-actions.ts'

type Msg =
    | {
          readonly _tag: 'SlotEquipped'
          readonly slot: string
          readonly itemId: string
          readonly version: number
      }
    | { readonly _tag: 'SlotCleared'; readonly slot: string }

interface Plan {
    readonly version: number
}

const SLOTS = ['head', 'chest'] as const

const plannerAgent = agentActions<Msg, Plan>()({
    equipItem: {
        description: 'Equip an item.',
        effect: 'write',
        input: {
            slot: agentField.oneOf({ values: SLOTS, description: 'Gear slot' }),
            itemId: agentField.oneOf({
                values: ['helm-a', 'helm-b'],
                description: 'Item id',
            }),
        },
        toMessage: (input, plan) => ({
            _tag: 'SlotEquipped',
            slot: input.slot,
            itemId: input.itemId,
            version: plan.version,
        }),
    },
    removeItem: {
        description: 'Empty a slot.',
        effect: 'write',
        input: {
            slot: agentField.oneOf({
                values: SLOTS,
                description: 'Gear slot to empty',
            }),
        },
        toMessage: (input) => ({ _tag: 'SlotCleared', slot: input.slot }),
    },
})

describe('agent actions: schemas, checks and the Messages they send', () => {
    it('publishes each action as <panel>.<name> with a JSON Schema', () => {
        const tools = agentToolDescriptors({
            panel: 'planner',
            actions: plannerAgent,
        })
        expect(tools.map((t) => [t.name, t.effect])).toEqual([
            ['planner.equipItem', 'write'],
            ['planner.removeItem', 'write'],
        ])
        expect(tools[1]?.inputSchema).toEqual({
            type: 'object',
            properties: {
                slot: {
                    type: 'string',
                    enum: ['head', 'chest'],
                    description: 'Gear slot to empty',
                },
            },
            required: ['slot'],
            additionalProperties: false,
        })
        expect(
            inputJsonSchema({
                n: agentField.int({ description: 'n', min: 1, max: 5 }),
                t: agentField.text({ description: 't', maxLength: 10 }),
            })
        ).toMatchObject({
            properties: {
                n: { type: 'integer', minimum: 1, maximum: 5 },
                t: { type: 'string', minLength: 1, maxLength: 10 },
            },
        })
    })

    it('rejects anything off-schema: non-objects, unknown fields, values outside the enum, empty text', () => {
        const spec = {
            slot: agentField.oneOf({
                values: ['head', 'chest'],
                description: 's',
            }),
            note: agentField.text({ description: 'n', maxLength: 5 }),
        }
        expect(checkAgentInput({ spec, raw: 'head' })._tag).toBe('Invalid')
        expect(checkAgentInput({ spec, raw: null })._tag).toBe('Invalid')
        expect(
            checkAgentInput({
                spec,
                raw: { slot: 'head', note: 'ok', extra: 1 },
            })
        ).toEqual({ _tag: 'Invalid', problems: ['unknown field `extra`'] })
        expect(
            checkAgentInput({ spec, raw: { slot: 'legs', note: '' } })
        ).toEqual({
            _tag: 'Invalid',
            problems: [
                '`slot` must be one of head, chest',
                '`note` must be text of 1 to 5 characters',
            ],
        })
        expect(
            checkAgentInput({ spec, raw: { slot: 'chest', note: 'hi' } })
        ).toEqual({
            _tag: 'Valid',
            input: { slot: 'chest', note: 'hi' },
        })
    })

    it('a valid call sends the Message built from the panel context; an invalid one sends nothing', () => {
        const sent: Msg[] = []
        const send = (m: Msg) => {
            sent.push(m)
        }
        expect(
            runAgentAction({
                spec: plannerAgent.equipItem,
                raw: { slot: 'head', itemId: 'helm-a' },
                context: { version: 3 },
                send,
            })
        ).toEqual({ _tag: 'Sent', message: 'SlotEquipped' })
        expect(
            runAgentAction({
                spec: plannerAgent.equipItem,
                raw: { slot: 'head', itemId: '<script>' },
                context: { version: 3 },
                send,
            })._tag
        ).toBe('Rejected')
        expect(sent).toEqual([
            {
                _tag: 'SlotEquipped',
                slot: 'head',
                itemId: 'helm-a',
                version: 3,
            },
        ])
    })
})
