import { matchTag } from "@alecsibilia/ui-kit/logic";
export const update = (model: any, msg: any) => matchTag(msg, { A: () => model, B: () => model });
export const tone = (layer: "a" | "b") => {
  switch (layer) {
    case "a": return 1;
    default: return 2;
  }
};
