import { Form as KitForm, Form } from "@alecsibilia/ui-kit/view";
import { TextField } from "@alecsibilia/ui-kit/ui";
import { plannerMutations } from "./planner.mutations.ts";
import * as Feedback from "../feedback/feedback.mutations";

export const Save = () => (
  <Form mutation={plannerMutations.saveDraft}>
    <TextField name="title" />
  </Form>
);
export const Send = () => <KitForm mutation={Feedback.feedbackMutations.submit} />;
