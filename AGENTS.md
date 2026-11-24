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
