import { createModel } from "@alecsibilia/ui-kit/view";
import { Button } from "@alecsibilia/ui-kit/ui";
import { init, update } from "./form.model.ts";
import { log } from "./log.ts";

export function Form(props: { readonly onFix: () => void; readonly onHelp: () => void }) {
  const [form, send] = createModel({ init, update });
  const retry = () => send({ _tag: "Retried" });
  return (
    <>
      <Button onClick={() => props.onFix()}>Fix</Button> {/* expect */}
      <Button onClick={props.onHelp}>Help</Button> {/* expect */}
      <Button onClick={retry}>Retry</Button> {/* expect */}
      <Button onClick={() => log(form())}>Log</Button> {/* expect */}
      <Button onClick={() => { send({ _tag: "A" }); }}>A</Button> {/* expect */}
      <Button onClick={log}>Log</Button> {/* expect */}
    </>
  );
}
