import { createWorker } from "@alecsibilia/ui-kit/worker";
import { AppLayer } from "../src/server/layer.ts";
import { LIVE_ROOMS } from "../src/live-rooms.ts";
import { RESOURCES } from "../src/resources.ts";
import { routes } from "../src/routes.ts";
export default createWorker({ routes, layer: AppLayer, rooms: LIVE_ROOMS, resources: RESOURCES });
