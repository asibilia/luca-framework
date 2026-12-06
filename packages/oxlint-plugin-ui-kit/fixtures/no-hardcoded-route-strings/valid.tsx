import { routes } from "./routes.ts";
import { Link } from "@alecsibilia/ui-kit/ui";

export const FEED = "/live/feed";
export const icon = "/favicon.svg";
export const parts = (p: string) => p.split("/").join("/");
export const chars = "/characters";
export const deep = "/architecture/extra";
export const nav = { to: "Architecture" } as const;
export const table = routes;
export const label = "Go to architecture";
export const View = () => <Link to="Architecture">Docs</Link>;
export const title = { href: "/elsewhere-label" }.href.length;
