---
'@alecsibilia/ui-kit': patch
---

#954: form fields for phone designs. `/view` gains `FormTextArea` (a text area bound to the kit `Form`: its no-JS value and field error), `FormCodeField` (a one-time code drawn as one box per character over one real input, `autocomplete="one-time-code"`, exactly `length` characters, a gap after each of `groups`; the server normalises the code), `FormChoiceTiles` and `FormSegmentedControl` (form-bound, so they work with JS off). `/ui` gains `ChoiceTiles` (radios drawn as tiles with a picture, a name and a line of description; `media` is a render prop passed in the island's own JSX) and `SegmentedControl`'s `asideOptions` (more values of the same field, drawn apart). The new styles are in `fields.css` and read the input shape tokens.
