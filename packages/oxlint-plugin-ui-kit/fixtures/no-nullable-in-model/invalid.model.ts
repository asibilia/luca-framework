export type Model = {
  readonly selected: string | null; // expect
  readonly hovered: number | undefined; // expect
  readonly note?: string; // expect
};
export interface Draft {
  readonly title?: string; // expect
  readonly owner: { readonly id: string } | null | undefined; // expect 2
}
