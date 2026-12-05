export const update = (model: any, msg: any) => {
  switch (msg._tag) { // expect
    case "A": return model;
    default: return model;
  }
};
export const label = (s: any) => {
  switch (s["_tag"]) { // expect
    default: return "";
  }
};
