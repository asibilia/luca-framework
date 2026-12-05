import { createModel, Island, usePageModel } from "@alecsibilia/ui-kit/view";
import { Card } from "@alecsibilia/ui-kit/ui";
import { ROWS } from "./catalog.ts";
import { hostPage, init, islandProps, totalOf, update } from "./host.model.ts";

export function Host(props: { readonly sendUp: (m: unknown) => void; readonly title: string }) {
  const [state, send] = createModel({ init, update });
  const [page, sendPage] = usePageModel(hostPage);
  const extra = { size: 3 };
  return (
    <>
      <Island
        wake="load"
        load={() => import("./a-island.lazy.tsx")}
        props={{
          rows: ROWS,
          total: totalOf(ROWS),
          title: props.title,
          label: `Total ${state().count}`,
          flags: [1, "two", true, null],
          nested: { open: state().open, ids: [...state().ids] },
          ...extra,
        }}
        send={send}
        fallback={<Card title="fallback" />}
      />
      <Island wake="load" load={() => import("./b-island.lazy.tsx")} props={islandProps(page())} send={sendPage} fallback={<Card title="b" />} />
      <Island wake="load" load={() => import("./c-island.lazy.tsx")} props={{}} send={props.sendUp} fallback={<Card title="c" />} />
    </>
  );
}
