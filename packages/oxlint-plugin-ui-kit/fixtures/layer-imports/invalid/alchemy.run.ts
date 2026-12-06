import { uiKitApp } from "@alecsibilia/ui-kit/alchemy";
import { routes } from "./src/routes.ts"; // expect
import { createWorker } from "@alecsibilia/ui-kit/worker"; // expect
export default uiKitApp({ routes, createWorker });
