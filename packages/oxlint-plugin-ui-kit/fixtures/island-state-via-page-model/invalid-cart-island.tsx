import { usePageModel } from "@alecsibilia/ui-kit/view";
import { cartPage } from "./cart.page-model.ts";

// A hydrated island module (`-island.tsx`): only its default component.
export const shared = { count: 0 }; // expect

export default function CartIsland() {
  const [cart] = usePageModel(cartPage);
  return <Card title={cart().title} />;
}
