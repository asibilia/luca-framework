export function connect(url: string) {
  const a = new WebSocket(url); // expect
  const b = new window.WebSocket(url); // expect
  const c = new globalThis.WebSocket(url, ["v1"]); // expect
  const Ctor = WebSocket;
  return [a, b, c, Ctor];
}
