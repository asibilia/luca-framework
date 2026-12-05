import { uiKitApp } from "@alecsibilia/ui-kit/alchemy";
import * as Alchemy from "alchemy";
import { LIVE_ROOMS } from "./src/live-rooms.ts";
import { RESOURCES } from "./src/resources.ts";
export default uiKitApp({ rooms: LIVE_ROOMS, resources: RESOURCES, alchemy: Alchemy });
