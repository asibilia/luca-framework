import { createModel } from "@alecsibilia/ui-kit/view";
import { Button, Input } from "@alecsibilia/ui-kit/ui";
import { init, onKey, update } from "./form.model.ts";

export function Form(props: { readonly sendParent: (m: unknown) => void }) {
  const [form, sendForm] = createModel({ init, update });
  return (
    <>
      <Input value={form().text} onInput={(text) => sendForm({ _tag: "Typed", text })} />
      <Button onClick={() => sendForm({ _tag: "Submitted" })}>Go</Button>
      <Button onClick={() => props.sendParent({ _tag: "Closed" })}>Close</Button>
      <Input onKeyDown={onKey} />
    </>
  );
}
