import { lazyPage } from "@alecsibilia/ui-kit/logic";
export const routes = {
  Home: { path: "/", page: lazyPage(() => import("./views/home.tsx")) }, // expect
  Plan: { path: "/plan", page: lazyPage(() => import("./pages/plan-detail.tsx")) }, // expect
  Other: { path: "/other", page: lazyPage(() => import("../other/src/pages/x-page.tsx")) }, // expect
};
