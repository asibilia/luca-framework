import { definePageModel } from "@alecsibilia/ui-kit/logic";

// A page model definition (data) at module scope is fine: the kit creates
// the model once per page.
export const init = { count: 0 };
export const update = (model: { count: number }) => model;
export const chartPage = definePageModel({ init, update });
