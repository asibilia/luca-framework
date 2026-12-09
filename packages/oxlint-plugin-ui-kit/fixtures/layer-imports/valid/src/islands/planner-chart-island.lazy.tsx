import { CodeEditorSurface, CollabText } from "@alecsibilia/ui-kit/elements/editor";
import { ChartFrame } from "@alecsibilia/ui-kit/ui/chart";
export default function ChartIsland() {
  return <ChartFrame><CodeEditorSurface collab={CollabText} /></ChartFrame>;
}
