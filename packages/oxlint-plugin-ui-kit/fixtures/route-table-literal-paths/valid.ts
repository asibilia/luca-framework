import type { RouteTable } from "@alecsibilia/ui-kit/logic";

export const routes = {
  Home: { path: "/", render: "ssr", page: () => import("./home.tsx") },
  Character: { path: "/characters/:characterId", render: "ssr", page: () => import("./c.tsx") },
  Gear: { path: "/characters/:characterId/gear/:slot", render: "ssr", page: () => import("./g.tsx") },
  About: { path: "/about-us", render: "prerender", page: () => import("./a.tsx") },
  NotFound: { path: null, render: "ssr", page: () => import("./n.tsx") },
} as const satisfies RouteTable;

// Not a route table: any shape.
export const links = { home: { path: `/${"x"}` } };
