import { CodeEditor } from "@alecsibilia/ui-kit/ui/code-editor";
import { CollabText } from "@alecsibilia/ui-kit/live/collab";
export default function ChartIsland() {
  return <CodeEditor collab={CollabText} />;
}
