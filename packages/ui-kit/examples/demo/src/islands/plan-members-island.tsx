import {
    Badge,
    Card,
    HiddenInput,
    Notice,
    Spinner,
    Stack,
    Text,
} from '@alecsibilia/ui-kit/ui'
import {
    createModel,
    For,
    Form,
    FormField,
    FormSubmit,
    Query,
} from '@alecsibilia/ui-kit/view'

import { createPlanMembersCommands } from '../commands/plan-members.commands.ts'
import {
    initPlanMembers,
    memberRows,
    membersSummary,
    roleTone,
    updatePlanMembers,
    type MemberRow,
} from '../models/plan-members.model.ts'
import { planCollabMutations } from '../mutations/plan-collab.mutations.ts'
import { planCollabQueries } from '../queries/plan-collab.queries.ts'

/**
 * Island: who may edit the plan's notes, and the owner's invite form. The
 * form posts without JS (the server function's form action) and is
 * enhanced with JS (Message → Command → mutation; the members refetch).
 */
export default function PlanMembersIsland(props: { readonly planId: string }) {
    const [model, send] = createModel({
        init: () => initPlanMembers(props.planId),
        update: updatePlanMembers,
        commands: createPlanMembersCommands(),
    })
    return (
        <Card title="Who edits the notes" testId="plan-members-card">
            <Query
                query={planCollabQueries.members}
                input={props.planId}
                pending={<Spinner label="Loading members..." />}
                ok={(members) => (
                    <Stack gap="sm">
                        <Text variant="muted">{membersSummary(members)}</Text>
                        <Stack direction="row" gap="xs">
                            <For
                                each={memberRows(members)}
                                keyed={(row: MemberRow) => row.id}
                            >
                                {(row) => (
                                    <Badge tone={roleTone(row())}>
                                        {row().name} · {row().role}
                                    </Badge>
                                )}
                            </For>
                        </Stack>
                    </Stack>
                )}
            />
            <Form
                mutation={planCollabMutations.invite}
                status={model().invite}
                success={
                    <Notice
                        tone="success"
                        title="Invited: they can edit the notes now"
                    />
                }
                testId="invite-form"
                layout="inline"
                errorTitle="Couldn't invite"
                onSubmit={(fields) => send({ _tag: 'InviteSubmitted', fields })}
            >
                <HiddenInput name="plan_id" value={props.planId} />
                <FormField
                    name="display_name"
                    label="Invite by display name"
                    hint="Owner only. The first signed-in user to invite someone owns an unowned plan."
                    testId="invite-name"
                />
                <FormSubmit pendingLabel="Inviting..." testId="invite-submit">
                    Invite to edit
                </FormSubmit>
            </Form>
        </Card>
    )
}
