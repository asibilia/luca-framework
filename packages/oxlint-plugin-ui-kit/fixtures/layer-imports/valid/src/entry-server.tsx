import { createPageRenderer } from "@alecsibilia/ui-kit/render";
import App from "./app.tsx";
import Document from "./document.tsx";
import { routes } from "./routes.ts";
export default createPageRenderer({ App, Document, routes });
