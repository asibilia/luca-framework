import { hydrate, Hydration, NoHydration } from "@solidjs/web"; // expect 3
import * as web from "@solidjs/web";
import { Hydration as KitHydration } from "@alecsibilia/ui-kit/view"; // expect
import { Card } from "@alecsibilia/ui-kit/ui";

export { NoHydration as Static } from "@alecsibilia/ui-kit/view"; // expect

export function Page() {
  return (
    <>
      <NoHydration>
        <Card title="static" />
      </NoHydration>
      <web.NoHydration>{/* expect */}
        <Card title="static" />
      </web.NoHydration>
      <KitHydration id="x">
        <Card title="island" />
      </KitHydration>
      <Hydration id="y">
        <Card title="island" />
      </Hydration>
    </>
  );
}

export const wake = (el: Element) => {
  setTimeout(() => web.hydrate(() => <Card title="late" />, el), 50); // expect
  hydrate(() => <Card title="x" />, el);
};

// Solid's private hydration state is kit-only (client navigation's reset).
export const reset = () => {
  (window as unknown as { _$HY: { done: boolean } })._$HY.done = false; // expect 2
  return (globalThis as Record<string, unknown>)["_$HY"]; // expect
};
