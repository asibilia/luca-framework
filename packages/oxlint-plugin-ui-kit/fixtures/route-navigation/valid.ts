import type { RouteTable } from "@alecsibilia/ui-kit/logic";

type Section = "app" | "account";

export const routes = {
  Home: { path: "/", render: "ssr", navigation: { client: "app" }, presence: true, page: () => import("./home.tsx") },
  Plan: { path: "/plans/:planId", render: "ssr", navigation: { client: "app" }, speculate: "prefetch", page: () => import("./plan.tsx") },
  Docs: { path: "/docs", render: "prerender", navigation: "document", speculate: "prerender", presence: false, page: () => import("./docs.tsx") },
  Account: { path: "/account", render: "ssr", auth: "required", speculate: "none", navigation: { client: "account" }, page: () => import("./account.tsx") },
  NotFound: { path: null, render: "ssr", page: () => import("./nf.tsx") },
} as const satisfies RouteTable<Section>;
