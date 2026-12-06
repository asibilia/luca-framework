import { AppScope } from "@alecsibilia/ui-kit/view";
import { NavBar } from "@alecsibilia/ui-kit/ui";
import { shellPage } from "./page-models/shell.page-model.ts";
import { routes } from "./routes.ts";
import { ShellViewerBadge } from "./views/shell-viewer-badge.tsx";
export default function App() {
  return <AppScope routes={routes} page={shellPage}><NavBar /><ShellViewerBadge /></AppScope>;
}
