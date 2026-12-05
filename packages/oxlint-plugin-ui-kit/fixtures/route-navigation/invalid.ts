import type { RouteTable } from "@alecsibilia/ui-kit/logic";

const mode = "client";
const section = "app";

export const routes = {
  Docs: {
    path: "/docs",
    render: "prerender",
    navigation: { client: "app" }, // expect
    page: () => import("./docs.tsx"),
  },
  Account: {
    path: "/account",
    render: "ssr",
    auth: "required",
    speculate: "prerender", // expect
    navigation: { client: "acount" }, // expect
    page: () => import("./account.tsx"),
  },
  Home: {
    path: "/",
    render: "ssr",
    navigation: mode, // expect
    speculate: "eager", // expect
    presence: 1, // expect
    page: () => import("./home.tsx"),
  },
  Legacy: { path: "/legacy", render: "ssr", navigation: "client", page: () => import("./legacy.tsx") }, // expect
  Computed: { path: "/c", render: "ssr", navigation: { client: section }, page: () => import("./c.tsx") }, // expect
  NotFound: { path: null, render: "ssr", page: () => import("./nf.tsx") },
} as const satisfies RouteTable<"app" | "account">;
