export const SaveState = { Idle: "Idle", Saving: "Saving" } as const;
export type SaveState = (typeof SaveState)[keyof typeof SaveState];
export type Modal = { readonly _tag: "Closed" } | { readonly _tag: "Open" };
export interface Model {
  readonly save: SaveState;
  readonly modal: Modal;
  readonly isEnabled: (m: Model) => boolean;
}
export function isSaving(model: Model): boolean {
  return model.save === SaveState.Saving;
}
export const flag: boolean = true;
const initState = { save: SaveState.Idle, modal: { _tag: "Closed" } as Modal };
export type Inferred = typeof initState;
export const isOpen = (m: { modal: Modal }) => m.modal._tag === "Open";
