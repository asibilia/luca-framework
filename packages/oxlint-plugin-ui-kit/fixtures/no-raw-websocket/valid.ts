import { channel } from "@alecsibilia/ui-kit/logic";
import { decodeFrame } from "./feed.schema.ts";

export const subscriptions = () => [channel({ url: "/live/feed", decode: decodeFrame, toMessage: (frame) => ({ _tag: "FramePushed", frame }) })];

// Worker side: accepting a socket is not a client socket.
export function accept() {
  const pair = new WebSocketPair();
  return pair[1];
}
