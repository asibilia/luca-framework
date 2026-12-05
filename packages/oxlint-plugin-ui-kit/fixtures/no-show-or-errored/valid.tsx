import { Match, PageBoundary } from "@alecsibilia/ui-kit/view";
export const V = (p: any) => <PageBoundary><Match on={p.s}>{{ A: () => <Showcase />, B: () => null }}</Match></PageBoundary>;
