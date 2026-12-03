# AGENTS.md

## Scope
- This repository holds **editor-only plugins** for ProseMirror editors: functionality too
  specific for the QTI editor's core packages (`@citolab/prose-qti`, `@citolab/prose-extensions`).
- A package-level `AGENTS.md` may add stricter rules for that package, but may not weaken these.

## Repository Map
- `packages/core` — `@citolab/prose-plugin-core`: the plugin bundle contract and `installPlugins`.
- `packages/prosekit` — `@citolab/prose-plugin-prosekit`: optional adapter turning bundles into ProseKit extensions.
- `packages/anchoring` — `@citolab/prose-plugin-anchoring`: range tracking and re-anchoring (positions + quote), shared by annotation-style plugins.
- `packages/marker` — `@citolab/prose-plugin-marker`: highlighter-pen marker. Headless main entry; optional ready-made components under `/components`.

## Non-negotiable Rules
- **ProseMirror only.** Runtime code depends on `prosemirror-*` (as `peerDependencies`) and on
  sibling packages in this repo. Nothing from `@citolab/prose-qti` or `@citolab/prose-extensions`
  at runtime; QTI packages may appear only as `devDependencies` for integration tests.
- **No ProseKit in plugins.** ProseKit appears only in `packages/prosekit`, as an optional peer.
- **Editor-only.** A plugin must never change the host's document content or exported output.
  State that must persist is exposed through `serialize` / `restore`; the host decides whether and
  where to store it.
- **Serialized plugin state is unversioned.** Change its shape additively only.
- **Behaviour vs authoring affordances.** Bundles keep always-installed behaviour separate from
  opt-in authoring affordances (buttons, authoring keymaps), so read-only hosts can show plugin
  state without the tools that create it.
- **One copy of ProseMirror.** Keep `prosemirror-*` as peers in packages and pinned through
  `overrides` in `pnpm-workspace.yaml`.

## Building a Plugin
Follow these when writing or changing a plugin package. The decision numbers point to
`docs/plan.md`, which has the reasoning; read it before departing from any of them.

### Shape
- Export a **factory** that returns a `PluginBundle` from `@citolab/prose-plugin-core` (D23, D43).
  Each call creates its own `PluginKey`. Host context such as the current author comes in through
  the factory's options (D30).
- The bundle `id` is **fixed per plugin** (e.g. `"marker"`); hosts never choose it (D44).
- List `@citolab/prose-plugin-core` as a **peer dependency** (plus a `devDependency` for the
  workspace), never as a regular dependency (D40).
- The main entry is **headless** (commands, state queries, CSS). Lit components go in the optional
  `/components` subpath (D7).
- Ship CSS as an **exported stylesheet** the host imports; never inject styles (D39). Namespace
  decoration classes and attributes by bundle id.

### Commands and keys
- Export every command as a **named package export**; that is the typed way to call it (D25).
- Put key-bound commands in `actions` (always installed) or `authoringActions` (only with
  `authoring: true`). An action name appears in only one of the two (D38, D42).
- An action has **one default key or none** (D46, D51). Do not rely on Enter, Backspace, Delete
  or the arrow keys: the host's own keymap takes them first (D32).

### Persistence (`serialize` / `restore`)
- `serialize` returns a **JSON-compatible** value. Change its shape **additively only** (D20).
- `restore` treats its input as `unknown` and **validates it** before use (D47).
- Build every restore transaction with **`createRestoreTransaction(state)`** from core, so it stays
  out of undo history (D37, D52).
- A valid restore **replaces** the plugin's state; it never merges (D35).
- On malformed data, `restore` **never throws**. It returns `createRestoreTransaction(state)`
  unchanged and reports one `restore-malformed` warning to `onWarning`, or to `console.warn` when
  no callback is given (D49, D53).
- Plugins **never show UI** for problems (no `alert`, no toasts of their own): they report a
  `PluginWarning` and the host decides how to show it (D53).

### Tests every plugin with persistence must have
- A `serialize` → `restore` round trip gives back the same plugin state.
- Restoring the same data twice gives the same result (D35).
- A restore transaction has `addToHistory` set to `false` (D37).
- Malformed data does not throw, changes nothing, and produces exactly one `restore-malformed`
  warning, sent to `onWarning` when given and to `console.warn` otherwise (D49, D53).

## Canonical Commands
- Install: `pnpm install`
- Build all packages: `pnpm build`
- Typecheck: `pnpm typecheck`
- Tests: `pnpm test`
- Lint (non-mutating): `pnpm lint:check`
- Describe a release-worthy change: `pnpm changeset` (packages are versioned independently)

## Component File Organization
- Lit components under `packages/*/src/components/<name>/` follow folder-file matching:
  `<name>/<name>.ts` + `<name>/index.ts`, where the index imports then re-exports
  (`import './<name>.js'; export * from './<name>.js';`) so `@customElement` registration runs.

## Testing Architecture
- **Stories render. Tests interact.** Stories (once Storybook is added) only mount an editor;
  no interaction logic and no `play` functions. All interaction lives in sibling
  `*.browser.test.ts` files.
- **Real events only.** Drive the UI with vitest browser-mode `page` locators and `userEvent`
  (CDP-backed, trusted events). Never `element.click()`, `dispatchEvent(...)`, or hand-built
  events — ProseMirror selection and composition state only behave correctly under trusted events.
- **Querying:** pierce shadow DOM with `shadow-dom-testing-library` (`*ByShadowText`,
  `*ByShadowLabelText`). Prefer text/label queries over CSS; `part` is a styling contract, not a
  test contract.
- **Placement:** `*.browser.test.ts`, colocated under `packages/**/src/`.
- Tests resolve sibling packages to their `src` (see `vitest.config.ts`), so no build is needed to
  test.

## Safety And Review
- Do not use destructive git operations unless explicitly requested.
- Do not revert unrelated working tree changes.
- Surface behavioural risks, compatibility concerns and unverified assumptions in handoff.
