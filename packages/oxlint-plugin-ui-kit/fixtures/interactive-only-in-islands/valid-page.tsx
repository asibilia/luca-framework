import { Form, FormField, FormSubmit, Island, usePageModel } from "@alecsibilia/ui-kit/view";
import { Button, Card, Popover, Text } from "@alecsibilia/ui-kit/ui";
import { accountMutations } from "./account.mutations.ts";
import { islands } from "./islands.ts";
import { cartLabel, cartModel, formIdle } from "./page.model.ts";

// Static page: reads the page model (init state renders on the server),
// renders table islands, and keeps a no-JS form.
export default function ShopPage() {
  const [cart] = usePageModel(cartModel);
  return (
    <Card title={cartLabel(cart())}>
      <Text>Static content</Text>
      <Popover label="Details"><Text>Works with JS off</Text></Popover>
      <Form mutation={accountMutations.rename} status={formIdle}>
        <FormField name="displayName" label="Name" />
        <FormSubmit>Save</FormSubmit>
      </Form>
      <Island of={islands.planner} props={{ count: cart().count }} />
      <Island of={islands.cart} props={{ count: cart().count }} fallback={<Button>Open cart</Button>} />
    </Card>
  );
}
