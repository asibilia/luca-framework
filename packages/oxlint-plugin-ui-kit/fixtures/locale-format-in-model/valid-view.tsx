import { formatClock } from "./valid.model.ts";
export const View = (props: { readonly at: number }) => <span>{formatClock(props.at)}</span>;
