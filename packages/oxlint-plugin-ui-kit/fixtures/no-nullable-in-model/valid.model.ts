export type Selection = { readonly _tag: "None" } | { readonly _tag: "Some"; readonly id: string };
export type Model = { readonly selection: Selection; readonly modal: "Closed" | "Open" };
export interface Row { readonly id: string; readonly label: string }
export const find = (rows: readonly Row[], id: string): Row | undefined => rows.find((r) => r.id === id);
export type Handler = (value: string | undefined) => void;
