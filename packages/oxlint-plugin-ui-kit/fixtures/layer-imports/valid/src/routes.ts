import { lazyPage } from "@alecsibilia/ui-kit/logic";
import { SITE } from "./site.ts";
export const routes = { Plan: { path: "/plan", page: lazyPage(() => import("./pages/plan-detail-page.tsx")) } };
export type AppRoutes = typeof routes;
export const site = SITE;
