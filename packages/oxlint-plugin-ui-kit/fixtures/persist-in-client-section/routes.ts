import type { RouteTable } from "@alecsibilia/ui-kit/logic";

// The table the sibling fixtures are pages of (found as the nearest `routes.ts`).
export const routes = {
  Home: { path: "/", render: "ssr", navigation: { client: "app" }, page: () => import("./valid-home-page.tsx") },
  Plan: {
    path: "/plans/:planId",
    render: "ssr",
    // a comment with { braces, and a "quote"
    navigation: { client: "app" },
    page: () => import("./valid-plan-page"),
  },
  Docs: { path: "/docs", render: "prerender", navigation: { client: "app" }, page: () => import("./invalid-docs-page.tsx") },
  Account: { path: "/account", render: "ssr", page: () => import("./invalid-account-page.tsx") },
  NotFound: { path: null, render: "ssr", page: () => import("./nf.tsx") },
} as const satisfies RouteTable<"app">;
