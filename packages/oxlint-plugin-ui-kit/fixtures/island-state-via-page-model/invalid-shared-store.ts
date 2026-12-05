import { createModel, definePageModel } from "@alecsibilia/ui-kit/view";
import { createSignal } from "./reexported-signals.ts";
import { init, update } from "./store.model.ts";

// A plain module two islands import: module-level state behind the page model.
export const store = createModel({ init, update }); // expect
export const [count, setCount] = createSignal(0); // expect

export function makeLocal() {
  return createModel({ init, update });
}

export function makePage() {
  return definePageModel({ name: "per-call", init, update }); // expect
}
