import type { RouteTable } from "@alecsibilia/ui-kit/logic";

export const routes = {
  Home: { path: "/", render: "ssr", navigation: { client: "app" }, page: () => import("./home.tsx") },
  Docs: { path: "/docs", render: "ssr", page: () => import("./docs.tsx") },
  NotFound: { path: null, render: "ssr", page: () => import("./nf.tsx") },
} as const satisfies RouteTable<"app">;
