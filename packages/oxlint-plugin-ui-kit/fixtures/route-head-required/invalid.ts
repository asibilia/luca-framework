import type { RouteTable } from "@alecsibilia/ui-kit/logic";

const sharedHead = { title: "Shared", description: "Shared." };

export const routes = {
  Home: { path: "/", render: "ssr", page: () => import("./home.tsx") }, // expect
  About: {
    path: "/about",
    render: "prerender",
    head: { title: "About" }, // expect
    page: () => import("./about.tsx"),
  },
  Blank: {
    path: "/blank",
    render: "ssr",
    head: { title: "", description: "Empty title." }, // expect
    page: () => import("./blank.tsx"),
  },
  Shared: {
    path: "/shared",
    render: "ssr",
    head: sharedHead, // expect
    page: () => import("./shared.tsx"),
  },
  Spread: {
    path: "/spread",
    render: "ssr",
    head: { ...sharedHead }, // expect
    page: () => import("./spread.tsx"),
  },
  Param: {
    path: "/p/:id",
    render: "ssr",
    head: (route: { readonly params: Readonly<Record<string, string>> }) => ({ description: route.params.id ?? "" }), // expect
    page: () => import("./p.tsx"),
  },
  Public: { path: "/public", render: "ssr", auth: "public", page: () => import("./pub.tsx") }, // expect
  NotFound: { path: null, render: "ssr", page: () => import("./n.tsx") }, // expect
} as const satisfies RouteTable;
