const FMT = new Intl.NumberFormat("en-US"); // expect
export const View = (props: { readonly at: number }) => (
  <span>{new Date(props.at).toLocaleString("en-US", { timeZone: "UTC" })}</span> // expect
);
export const used = FMT;
