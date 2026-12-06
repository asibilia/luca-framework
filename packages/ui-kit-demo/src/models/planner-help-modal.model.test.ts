import { story } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import { Modal, updateHelpModal } from './planner-help-modal.model.ts'

describe('help-modal.model (strict enum)', () => {
    it('transitions Closed -> Open -> Closed', () => {
        story(updateHelpModal, Modal.Closed)
            .expectModel((m) => expect(m).toBe(Modal.Closed))
            .send({ _tag: 'Opened' })
            .expectModel((m) => expect(m).toBe(Modal.Open))
            .send({ _tag: 'Closed' })
            .expectModel((m) => expect(m).toBe(Modal.Closed))
    })
})
