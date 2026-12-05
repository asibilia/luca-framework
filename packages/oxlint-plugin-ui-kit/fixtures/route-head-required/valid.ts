import type { RouteTable } from "@alecsibilia/ui-kit/logic";

export const routes = {
  Home: {
    path: "/",
    render: "ssr",
    head: { title: "Home", description: "The start page.", jsonLd: [{ "@type": "WebSite" }] },
    page: () => import("./home.tsx"),
  },
  Character: {
    path: "/characters/:characterId",
    render: "ssr",
    head: (route: { readonly params: Readonly<Record<string, string>> }) => ({
      title: `Character ${route.params.characterId}`,
      description: "One character.",
    }),
    page: () => import("./c.tsx"),
  },
  Gear: {
    path: "/gear/:slot",
    render: "ssr",
    head: (route: { readonly params: Readonly<Record<string, string>> }) => {
      if (route.params.slot === "head") return { title: "Helmets", description: "Head slot." };
      return { title: "Gear", description: "Every slot." };
    },
    page: () => import("./g.tsx"),
  },
  // Auth-only pages may rely on the site defaults.
  Account: { path: "/account", render: "ssr", auth: "required", page: () => import("./a.tsx") },
  NotFound: {
    path: null,
    render: "ssr",
    head: { title: "Not found", description: "Nothing here.", robots: "noindex" },
    page: () => import("./n.tsx"),
  },
} as const satisfies RouteTable;

// Not a route table: any shape.
export const links = { home: { path: "/" } };
