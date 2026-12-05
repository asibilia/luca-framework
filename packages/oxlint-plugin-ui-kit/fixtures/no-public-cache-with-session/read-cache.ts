// Helper module (not a fixture itself): the app's per-read policy table.
declare const shared: (maxAge: number, swr: number, tags: () => readonly string[]) => unknown;
const PRIVATE = { _tag: "Private" };
export const READ_CACHE = {
  loadCatalog: shared(60, 300, () => ["catalog"]),
  loadMyPlan: PRIVATE,
  loadOff: shared(0, 0, () => []),
  loadInline: { _tag: "Shared", maxAgeSec: 5, staleWhileRevalidateSec: 5, tags: () => [] },
} as const;
