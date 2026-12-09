import type { Peer } from '@alecsibilia/ui-kit/live'
import { describe, expect, it } from 'bun:test'

import {
    initPresence,
    otherPeers,
    presenceLabel,
    presenceTone,
    updatePresence,
} from './presence.model.ts'

import { pageRoom } from '../live-rooms.ts'

const peer = (id: string, name = id): Peer => ({
    id,
    name,
    kind: 'Member',
    hue: 10,
})

describe('presence.model', () => {
    it("labels from the room's peers; offline drops them", () => {
        let m = initPresence(pageRoom('LiveDemo'))
        expect(presenceLabel(m)).toBe('Connecting...')
        m = updatePresence(m, {
            _tag: 'PresenceChanged',
            presence: {
                _tag: 'Here',
                self: 'me',
                peers: [peer('me'), peer('b', 'Bob')],
                tabs: 3,
                access: 'Reader',
            },
        })
        expect(presenceLabel(m)).toBe('2 people here')
        expect(presenceTone(m)).toBe('success')
        expect(otherPeers(m).map((p) => p.name)).toEqual(['Bob'])
        m = updatePresence(m, {
            _tag: 'PresenceChanged',
            presence: { _tag: 'Offline' },
        })
        expect(presenceLabel(m)).toBe('Offline · reconnecting')
        expect(otherPeers(m)).toEqual([])
    })
})
