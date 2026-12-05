export interface Model {
  readonly saving: boolean; // expect
  readonly open: true; // expect
}
export type Row = {
  readonly active: boolean; // expect
  readonly tags: ReadonlyArray<{ readonly on: false }>; // expect
};
export type Flags = Record<string, boolean>; // expect
// Inferred booleans: the type is read off a value.
const init = { saving: false, label: "x" };
export type Inferred = typeof init; // expect
export const initAs = { open: true } as const;
export type InferredConst = typeof initAs; // expect
export function initModel() {
  return { ready: 1 > 0 };
}
export type FromFn = ReturnType<typeof initModel>; // expect
export const initArrow = () => ({ nested: { done: !0 } });
export interface FromArrow {
  readonly model: ReturnType<typeof initArrow>; // expect
}
