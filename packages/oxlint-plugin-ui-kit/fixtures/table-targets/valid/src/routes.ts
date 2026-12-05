import { lazyPage } from "@alecsibilia/ui-kit/logic";
export const routes = {
  Home: { path: "/", page: lazyPage(() => import("./pages/home-page.tsx")) },
  Plan: { path: "/plan", page: lazyPage(() => import("./pages/plan-detail-page")) },
  Pkg: { path: "/pkg", page: lazyPage(() => import("some-package/page")) },
};
