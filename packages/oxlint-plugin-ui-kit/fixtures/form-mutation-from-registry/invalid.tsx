import { Form } from "@alecsibilia/ui-kit/view";
import { createMutationRegistry } from "@alecsibilia/ui-kit/view";
import { saveDraft } from "./planner.server.ts";
import { helpers } from "./helpers.ts";
import type { plannerMutations } from "./planner.mutations.ts";

const local = createMutationRegistry({ id: "x", mutations: { saveDraft: { run: saveDraft, invalidates: [] } } });

export const A = () => <Form mutation={local.saveDraft} />; // expect
export const B = () => <Form mutation={helpers.save} />; // expect
export const C = () => <Form />; // expect
export const D = () => <Form mutation={saveDraft} />; // expect
export const E = (p: { readonly m: typeof plannerMutations }) => <Form mutation={p.m.saveDraft} />; // expect
