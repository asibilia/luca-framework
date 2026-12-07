import { CodeEditor } from "@alecsibilia/ui-kit/ui/code-editor";
import { CollabText } from "@alecsibilia/ui-kit/live/collab";
import { ChartFrame } from "@alecsibilia/ui-kit/ui/chart";
export default function ChartIsland() {
  return <ChartFrame><CodeEditor collab={CollabText} /></ChartFrame>;
}
