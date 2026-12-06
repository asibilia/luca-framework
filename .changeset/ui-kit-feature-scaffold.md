---
'@alecsibilia/ui-kit': patch
---

`ui-kit feature <name> --add` scaffolds a feature across the layers (model and its test, view, island, page) and wires it into the island table, the route table and the lint feature list. `ui-kit feature <name> --remove` shows what deleting a feature would do, and `--remove --yes` deletes its files and registry entries, then reports the files that still import them.
