import type { RouteTable } from "@alecsibilia/ui-kit/logic";

const base = "/app";

export const table = {
  A: { path: `${base}/a`, render: "ssr" }, // expect
  B: { path: base, render: "ssr" }, // expect
  C: { path: "b/c", render: "ssr" }, // expect
  D: { path: "/d/", render: "ssr" }, // expect
  E: { path: "/e/*", render: "ssr" }, // expect
  F: { path: "/f/:id/:id", render: "ssr" }, // expect
  G: { path: "/g/{id}", render: "ssr" }, // expect
  H: { path: "/h/:id", render: "ssr" },
  I: { path: "/h/:other", render: "ssr" }, // expect
  J: { path: "/j?tab=1", render: "ssr" }, // expect
} as const satisfies RouteTable;
