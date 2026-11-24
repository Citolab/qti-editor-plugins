# qti-editor-plugins

Editor-only ProseMirror plugins, built for the QTI editor but usable in any ProseMirror host.

| Package | Purpose |
|---|---|
| `@citolab/prose-plugin-core` | Plugin bundle contract and `installPlugins` |
| `@citolab/prose-plugin-prosekit` | Optional ProseKit adapter |
| `@citolab/prose-plugin-anchoring` | Range tracking and re-anchoring for annotations |
| `@citolab/prose-plugin-marker` | Highlighter-pen marker |

All packages are empty shells for now. See `AGENTS.md` for the rules every package follows, and
`docs/plan.md` for the decisions behind them and what comes next.

```sh
pnpm install
pnpm typecheck
pnpm test
```
