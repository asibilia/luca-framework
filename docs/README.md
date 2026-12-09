# Luca documentation

Start with `GLOSSARY.md` for the domain words, then read the README of the package you're working in.

| Doc | What it covers |
| --- | --- |
| [../GLOSSARY.md](../GLOSSARY.md) | The domain words: spec, ticket, run, engine, gate, journal, board, and the rest |
| [../packages/engine/README.md](../packages/engine/README.md) | The engine: how a run moves, crash recovery, reviews, stuck work, the `luca-run` command line, memory, tests |
| [../packages/board/README.md](../packages/board/README.md) | The board, the Paseo plugin `luca-board`: `/luca-run`, the `engine.event` contract, settings, install, develop |
| [../packages/ui-kit/README.md](../packages/ui-kit/README.md) | The UI kit (`@alecsibilia/ui-kit`): a Solid 2 + Effect 4 kit for Cloudflare Workers apps. Its stack, install, subpaths, a minimal app, testing and lint |
| [../packages/ui-kit/examples/demo/README.md](../packages/ui-kit/examples/demo/README.md) | The UI kit's demo app: what each page proves, how to run it, its layout and tests |
| [agents/](agents/) | How agents use this repo: the [issue tracker](agents/issue-tracker.md), [triage labels](agents/triage-labels.md), and [domain docs](agents/domain.md) |
| [feature-map/](feature-map/index.md) | The features a user would recognise, how a user reaches each, and the test files that cover it, one page per area. The red check refuses a new test file no page lists (#583, #597) |
| [guides/coding-standards.md](guides/coding-standards.md) | Coding standards. One of the engine's rule files in `.luca/config.json` |
| [../packages/ui-kit/docs/ui-kit-rules.md](../packages/ui-kit/docs/ui-kit-rules.md) | The UI kit's framework rules and the owner's decisions behind them |
| [../packages/ui-kit/docs/ui-kit-architecture.md](../packages/ui-kit/docs/ui-kit-architecture.md) | The app architecture the UI kit imposes: data flow, rendering, page models, navigation, hosting costs, surprises, open questions |
| [../packages/ui-kit/docs/ui-kit-structure.md](../packages/ui-kit/docs/ui-kit-structure.md) | The UI kit's packages and subpaths, the layer-first app layout, the import matrix, lint and structure checks, `snake_case` on the wire |
| [../packages/ui-kit/docs/ui-kit-live-rooms.md](../packages/ui-kit/docs/ui-kit-live-rooms.md) | UI kit live rooms: presence, live cursors and collaborative docs on Durable Objects, their protocol and costs |
| [../packages/ui-kit/docs/ui-kit-page-transitions.md](../packages/ui-kit/docs/ui-kit-page-transitions.md) | UI kit page transitions: view transitions and speculation rules on every page, client navigation by named section |
| [../packages/ui-kit/docs/ui-kit-publishing.md](../packages/ui-kit/docs/ui-kit-publishing.md) | How the UI kit and its lint plugin publish to npm, the checks before each publish, and the owner's one-time npm setup per package |
| [migrating-to-v14.md](migrating-to-v14.md) | For v13 users: what's gone, what replaced it, and `luca doctor --fix` |

## Old Luca

Old Luca's docs (getting started, troubleshooting, design records, research, and the archive) were removed with old Luca. They are at the tag `old-luca-final`. To read one, run:

```bash
git show old-luca-final:docs/<path>
```

---

_Update this index when adding or moving docs._
