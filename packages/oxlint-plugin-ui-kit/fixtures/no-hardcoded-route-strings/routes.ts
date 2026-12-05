// The fixture's route table (exempt: it is the one place paths are spelled).
export const routes = {
  Home: { path: "/", render: "ssr" },
  Architecture: { path: "/architecture", render: "prerender" },
  Character: { path: "/characters/:characterId", render: "ssr" },
  NotFound: { path: null, render: "ssr" },
} as const;
