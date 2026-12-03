# Plugin library plan

Decisions taken on 2026-11-24 when this repository was set up. They are settled unless a later
entry here reverses them. Open questions are listed separately at the end.

## Goal

Some editor functionality is too specific for the QTI editor's core packages
(`@citolab/prose-qti`, `@citolab/prose-extensions`). It lives here, as reusable ProseMirror
plugins, so the core stays small and hosts install only what they need.

The first plugin is a **marker**: a highlighter pen for authors. Comments come later and reuse its
anchoring.

## Decisions

### What a plugin is

| # | Decision | Consequence |
|---|---|---|
| D0 | Plugins are **plain ProseMirror** (`() => Plugin`, `Command`, `NodeSpec`). ProseKit is never a dependency of a plugin or of the contract. | ProseKit hosts use an adapter (see D12). ProseKit can be a source of ideas, but converting a ProseKit extension into a plugin is the host's concern, not ours. |
| D1 | Plugins add **behaviour on existing nodes, UI, and authoring tooling** (marking text, comments). They do **not** add new QTI interaction types. | The closed interaction registry in `@citolab/prose-qti` (`registeredDescriptors` in `core/interactions/composer.ts`) does not need to open for v1. |
| D2 | Plugins are **editor-only**. Exported QTI is identical with or without them. | Plugin state never enters the document. |
| D3 | Plugins work in **any ProseMirror-based editor**, not only the QTI editor. | — |
| D4 | The first plugin is the **marker**. | — |

### State and persistence

| # | Decision | Consequence |
|---|---|---|
| D5 | **The host decides** whether and where plugin state is stored. Plugins expose `serialize` / `restore`. | The same shape as ProseKit's `commit` extension: the plugin produces JSON, the host stores it. |
| D8 | A marker carries a **range, a colour and metadata** (id, author, timestamp). | This prepares for comments, which attach to the same kind of anchored range. |
| D9 | Markers are **decorations plus plugin state**, not a schema mark. | The document and host schemas never change, so D2 holds automatically. In exchange, undo and re-anchoring on restore are work we own (D13, D14). |
| D14 | **Anchoring** stores positions plus a quote with prefix and suffix. If the positions no longer match the document on restore, the quote is searched for and the range re-anchored. | The matching algorithm needs a correctness argument before it is written. |
| D20 | Serialized plugin state is **unversioned**. Its shape may only change by adding to it. | **Risk:** hosts store this state, so a non-additive change breaks saved markers without any error. A version field would let `restore()` detect old data and report it even without migrations. Noted, not adopted. |

### Shape of the code

| # | Decision | Consequence |
|---|---|---|
| D6 | Runtime code depends on **`prosemirror-*` only**, as peer dependencies, plus sibling packages in this repo. Nothing from `@citolab/prose-*`. | — |
| D7 | Each plugin has a **headless core** (commands, state queries, CSS). Ready-made custom elements are a separate, optional entry point. | Hosts with their own UI never load Lit. |
| D10 | The plugin unit is a **descriptor-style typed bundle**. It keeps always-installed behaviour separate from opt-in authoring affordances, and includes `serialize` / `restore`. | Read-only hosts can show markers without the tools to create them. This mirrors `pluginFactories` / `decoratorPluginFactories` on `InteractionDescriptor` in `@citolab/prose-qti`. |
| D11 | This repo is a **monorepo of separate packages**. The contract, types, behaviour and UI all live here, not in the QTI editor core. | The "plugin layer" lives in this repo, not in qti-editor. |
| D12 | The host layer is a **ProseMirror-only `installPlugins(bundles, { authoring })`** that sits beside the contract. A ProseKit adapter is a separate opt-in package. | — |
| D15 | Packages: `core` (contract plus `installPlugins`), `prosekit` (adapter), `anchoring`, and one package per plugin with a `/components` subpath. | Scaffolded as `@citolab/prose-plugin-{core,prosekit,anchoring,marker}`. |
| D21 | Anchoring is its **own package**, shared by marker and comments. | — |
| D19 | Plugins load at **build time only**: hosts import them from npm. No loading from a URL at runtime. | No trust model or sandboxing needed. |

### Bundle contract (`@citolab/prose-plugin-core`)

| # | Decision | Consequence |
|---|---|---|
| D23 | A plugin is a **factory** (`createXPlugin(options)`) that returns a bundle. | Configuration is passed at creation, and each call gets its own `PluginKey`, so the same plugin can be installed with different options. |
| D24 | Behaviour and authoring affordances are **two fields**: `plugins` (always installed) and `authoringPlugins` (only with `authoring: true`). | The D10 split is visible in the type. This mirrors `pluginFactories` / `decoratorPluginFactories` on `InteractionDescriptor`. |
| D25 | Commands are **named package exports**, not bundle fields. | Fully typed without generics. The bundle carries only what `installPlugins` installs. Generic command discovery (e.g. a command palette) is not supported. |
| D26 | A bundle **cannot contribute schema**. | D2 holds by construction: a plugin cannot change the document because it cannot change the schema. |
| ~~D27~~ | ~~Keymaps are built inside the plugins with `keymap()`. There is no keymap field.~~ **Superseded by D31.** | — |
| ~~D28~~ | ~~Saved state can be restored **both at creation** (through factory options, used by the plugin state's `init`) **and by transaction** into a live editor.~~ **Superseded by D34.** | — |
| D29 | `serialize` / `restore` sit **on the bundle**, as an optional persistence field. | Hosts can save and load every installed plugin generically, keyed by bundle id. |
| D30 | Host context (e.g. the current author) is passed through **factory options**. | Core has no shared context concept. |

### Restore (decided 2026-11-25)

| # | Decision | Consequence |
|---|---|---|
| D34 | Saved state has **one entry point**: `bundle.restore`, which returns a transaction. At creation the host creates the state, applies the restore transaction, and only then mounts the view. Live editors apply the same transaction. Replaces D28. | There is one code path, so creation and live restore cannot drift apart. Factory options do not carry saved state. |
| D35 | A restore **replaces** the plugin's current state. It does not merge with it. | Restoring the same data twice gives the same result. There is no id-clash policy to design. |
| D36 | When the host replaces the document after a restore, restored ranges are **mapped through the transaction first; ranges that do not survive fall back to D14 quote re-anchoring**. | Markers survive reloading the same content. This behaviour depends on D14, which is not designed yet. |
| D37 | A restore transaction **sets `addToHistory: false`**. | It has no effect today, because a restore has no steps and `prosemirror-history` ignores step-less transactions. It states the intent, and stays correct if the D13 undo policy later puts marker changes into history. |

### Keymaps

| # | Decision | Consequence |
|---|---|---|
| D31 | Key bindings are **named actions on the bundle**, each with a command and default keys (e.g. `toggle` → `Mod-Shift-h`). Hosts override by action name, or unbind with `null`. `installPlugins` builds the `keymap()` plugin from the result. Replaces D27. | Bindings are data, so `installPlugins` can see every key. This partly reopens D25: commands that have a key binding are also exposed on the bundle, untyped. The typed way to call a command is still the named package export. |
| D32 | The host's own keymap wins through an **ordering rule only**: hosts place plugin output *after* their own plugins. The ProseKit adapter enforces this with `Priority.low`. In plain ProseMirror it is documented, not enforced. | A plain-PM host that ignores the rule lets plugins take its keys. Because the host's `baseKeymap` nearly always handles Enter, Backspace, Delete and the arrow keys, plugins never receive those keys. Plugins must not rely on them. |
| D33 | When two **plugins** bind the same key, `installPlugins` **warns, naming both bundles, and the earlier bundle keeps the key**. The host resolves it with a D31 override. | Clashes between a host and a plugin are not detected (no reserved-keys list): the host wins silently through D32. |
| D38 | Actions are split into **two fields: `actions` and `authoringActions`**, matching `plugins` / `authoringPlugins` (D24). `authoringActions` are bound only with `authoring: true`. | The D10 split shows in the type for key bindings too. Read-only hosts can still have keys, e.g. for jumping to the next marker. Overrides by name must search both maps. A name may not appear in both (D42). |
| D42 | An action name is **unique within a bundle**: it appears in `actions` or in `authoringActions`, never both. `installPlugins` rejects a duplicate at runtime, as it does duplicate bundle ids. | An override by action name always refers to exactly one command. The type cannot prevent duplicates, so this is a runtime check. |

### Naming (decided 2026-11-26)

| # | Decision | Consequence |
|---|---|---|
| D43 | "Plugin" is the **product term** (repo, packages, docs). The unit the contract types is a **bundle** (e.g. `PluginBundle`). ProseMirror's own `Plugin` keeps its name. | No renames. Avoids "a Plugin that contains plugins". The `createXPlugin` example name in D23 no longer applies; the factory name (`createMarkerBundle()` or plain `createMarker()`) is chosen when the contract is written. "Extension" stays reserved for `@citolab/prose-extensions` and ProseKit's `Extension`. |

### Contract details (decided 2026-12-03)

| # | Decision | Consequence |
|---|---|---|
| D44 | A bundle id is **fixed per plugin** (e.g. `"marker"`). Hosts do not choose it. | A plugin can be installed **once per editor**: a second copy is rejected as a duplicate id. This narrows D23. Each factory call still gets its own `PluginKey` and options, but different options apply to different editors, not within one. Saved state is always keyed by the same id. |
| D45 | `plugins` and `authoringPlugins` are **`Plugin[]`** (instances), not functions that create them. | Authoring plugins are created even in read-only hosts, just not installed. This differs from the `pluginFactories` naming in `@citolab/prose-qti`. |
| D46 | An action's default key is **a single string**. Host overrides are **one flat map** keyed `"<bundleId>.<action>"`, with a key string or `null` (unbind) as the value. | An action has at most one default key; an alias needs a second action. Because ids are fixed per plugin (D44), override keys are stable across hosts. |
| D47 | `serialize` returns **`unknown`** and `restore` takes **`unknown`**. | Each plugin validates its own saved data. The host stores the value as JSON. |
| D48 | `installPlugins` returns **`Plugin[]`** only. | Hosts cannot ask which bundle got which key. |
| D49 | When saved state is malformed, `restore` **returns a transaction that changes nothing**. It does not throw. | Loading the editor never fails because of saved plugin state. Unlike a successful restore (D35), the plugin's current state is kept, not replaced. The host is told through the D53 callback. |
| D50 | A duplicate bundle id and a duplicate action name (D42) both **throw, before anything is installed**. | `installPlugins` validates every bundle first and installs nothing if any check fails. |
| D51 | An action **may have no default key**. It ships unbound, and hosts can bind it with a D46 override. | Plugins can expose commands without claiming a key, which leaves fewer D33 clashes. |
| D52 | Core provides a **helper that starts a restore transaction with `addToHistory: false`** (D37). Plugins build `restore` on it. | D37 cannot be forgotten by a single plugin. Returned as-is, the helper's transaction is also the one that changes nothing for D49. |
| D53 | Warnings reach the host through a **callback**, so hosts can show a toast or any other message they choose. This covers both the D33 key clash and the D49 malformed restore. | Core and plugins never show UI themselves (no `window.alert`). When the host passes no callback, the warning goes to `console.warn`, so it is never lost silently. |
| D54 | `prosemirror-keymap` is a **peer dependency of core**, pinned through `overrides` like the other `prosemirror-*` packages. `installPlugins` builds its keymap with it. | Hosts must have `prosemirror-keymap` installed. In practice they already do, for `baseKeymap`. |
| D55 | A host override that names **no installed action** produces an **`unknown-override` warning**, and installation carries on. An override for an authoring action is not unknown when `authoring` is off. | One override map can be shared across editors with different plugins or modes. A typo shows up only as a warning. |
| D56 | A **host override beats a bundle's default key**. The action that loses the key is left unbound and reported as a `key-clash`. When two overrides claim the same key, D33 applies: the earlier bundle keeps it. | A host's explicit choice always takes effect, except against another explicit choice. |
| D57 | `installPlugins` returns, **for each bundle in order, its `plugins` then its `authoringPlugins`**, followed by **one keymap plugin** for all actions. The keymap is left out when nothing is bound. | Bundle order stays meaningful. A plugin's own props run before action keys. |
| D58 | The ProseKit adapter is **`definePluginBundles(bundles, options)`**, named after ProseKit's `define*` functions. It takes the same arguments as `installPlugins` and wraps the result at `Priority.low` (D32). | It reads like ProseKit code in a host: `union(defineBasicExtension(), definePluginBundles([marker]))`. |
| D59 | `definePluginBundles` **installs the bundles when it is called**, not when the editor is created. | A duplicate id throws where the host defines its extensions, and warnings are reported once even if ProseKit rebuilds its plugins. Switching `authoring` at runtime means calling it again and swapping the extension. |

### Styling and packaging (decided 2026-11-25)

| # | Decision | Consequence |
|---|---|---|
| D39 | Plugins ship CSS as an **exported stylesheet that the host imports** (like `@citolab/prose-qti/decorations.css`). There is no CSS field on the bundle, and `installPlugins` does not inject styles. | Works with any bundler and CSP, and the host controls the cascade. A host that forgets the import sees unstyled markers. |
| D40 | `@citolab/prose-plugin-core` is a **peer dependency** of `marker` and `prosekit`, not a regular dependency. | A host always has one copy of the contract and of `installPlugins`. Hosts must install core explicitly. Inside the workspace, `marker` and `prosekit` also list core as a devDependency so it resolves for builds and tests. |

### Release, testing, docs

| # | Decision |
|---|---|
| D16 | Changesets, with each package **versioned independently**. |
| D17 | Integration with a QTI host is tested **here**, with `@citolab/prose-qti` as a devDependency only. |
| D22 | This repo follows qti-editor's testing rules: stories render, tests interact through real Playwright events, no synthetic events. See `AGENTS.md`. |
| D18 | The only change in qti-editor for v1 is a **cookbook entry** on installing plugins into a QTI editor. Package changes there are not planned, but not ruled out. |

### Placement of qti-editor's `@citolab/prose-extensions` (decided 2026-11-26)

| # | Decision | Consequence |
|---|---|---|
| D41 | **If the core needs something to function, it ships with the core.** It does not live in an optional package that hosts must remember to install. | `@citolab/prose-extensions` mixes things the core needs with optional host choices, so it has to be split. This means package changes in qti-editor, which D18 did not plan for v1. |

An audit on 2026-11-26 of who imports each part of `@citolab/prose-extensions`, as input for D41.
These are findings, not decisions.

| Piece | Used by the core? | Changes the document? | Direction under D41 |
|---|---|---|---|
| `schema-gaps` | Imported: `prose-qti/src/item-roundtrip/import.ts`, `qti3-item-import/_shared/response-processing-gaps.ts` | No (analysis only) | Core |
| `clear-formatting` | Imported: `prose-qti/src/commands/clear-formatting.commands.ts` | Yes | Core |
| `prosekit/basic` | Imported: `prose-qti/src/integration/interactions/prosekit.ts` | Schema | Core |
| `node-attrs-sync` | **Needed but not imported.** Seven `prose-qti` interaction components dispatch `qti-prosemirror-node-attrs-change`, and only `nodeAttrsSyncPlugin` listens for it. Hosts must install it themselves (`apps/qti-example-editor/src/main.ts`, `apps/e2e/stories/prosemirror-base.ts`). A host that forgets loses attribute edits silently. | Yes | Core, installed by the core itself |
| `block-select` | Not imported; installed by hosts | No (selection only) | Candidate plugin for this repo, if the core does not implicitly depend on it |
| `paste-semantic-html` | Not imported; used in one `prose-qti` test | Yes (shapes pasted content) | Not this repo (fails D2). Home is open. |
| `prosekit/list`, `prosekit/marks` | No consumers found outside the docs site | Schema | Not this repo (fails D26). Home is open. |

## Defaults in place

These were assumed during scaffolding. Change them here if they turn out wrong.

- `prosemirror-*` packages are peer dependencies in every package and are pinned once through
  `overrides` in `pnpm-workspace.yaml`.
- `installPlugins` rejects duplicate bundle ids.
- Decoration classes and attributes are namespaced by plugin id.
- `marker/components` is declared side-effectful (`"sideEffects": ["./dist/components/**"]`) so
  bundlers keep the custom-element registration.

## Open questions

| Question | Where it gets decided |
|---|---|
| D13: the undo policy for markers. Decorations are not in `prosemirror-history`, so deleting marked text and then undoing currently loses the marker. | Marker spec |
| D14: the quote re-anchoring algorithm and its correctness argument. | Anchoring spec |
| D41: what does "ships with the core" mean? (1) Moved into `@citolab/prose-qti`, or (2) kept as a separate package that `prose-qti` depends on *and installs itself*? The failure D41 targets (`node-attrs-sync`) was already in the core repo but needed wiring by hand. `schema-gaps` is deliberately QTI-free, which argues for (2) for that piece. | Before changing packages in qti-editor |
| D41: where do optional pieces that change the document live (`paste-semantic-html`, `prosekit/list`, `prosekit/marks`)? (a) Keep `@citolab/prose-extensions` for "optional, generic, may change the document". (b) Relax D2 here to allow changes on user input. (c) Fold them into the core. Lean: (a), because it keeps D2 intact. | Before changing packages in qti-editor |
| D41: does the QTI editor implicitly depend on `block-select` (`NodeRangeSelection`) in its node views or UX? If it does, `block-select` belongs to the core, not here. Not verified: an implicit dependency, like `node-attrs-sync`'s event, would not show up in an import search. | Before moving `block-select` |
| D41 vs D18: is splitting `prose-extensions` part of v1, or after it? | Before changing packages in qti-editor |
| Which colours the marker offers, and which components `marker/components` ships. | Marker spec |
| Storybook: needed for the "stories render" half of D22. Not installed yet. | When the first plugin needs a visual story |
| Whether inline decorations render and style correctly inside `qti-*` interactions (shadow DOM with slotted content) and inside custom node views (match tabular, gap-match, interaction anchor). | Phase 6 |
| D33, D56: different spellings of the same key (`Mod-Shift-h` vs `Shift-Mod-h`, or `Mod-h` vs `Meta-h` on macOS) are not detected as a clash. `prosemirror-keymap` merges them and the *later* one silently wins, against D33. Either document "write keys in one canonical form", or normalise key names in core before resolving clashes. | Before the second plugin with actions |

## Phases

The phases marked **(owner)** contain design decisions the repository owner writes. Code in them
is not drafted by an agent.

1. **Scaffold.** Done: workspace, tooling, empty package shells.
2. **`core`: the bundle contract (owner)**, then `installPlugins` and the `prosekit` adapter.
3. **`anchoring`: the re-anchoring algorithm (owner)**, then range tracking through transactions
   and `serialize` / `restore` helpers.
4. **`marker` headless:** plugin state, decorations, commands, `serialize` / `restore`, and the
   **undo policy (owner)**.
5. **`marker/components`:** the optional ready-made UI.
6. **QTI integration tests:** markers render inside `qti-*` interactions and custom node views,
   and exported QTI is byte-identical with and without the plugin installed (D2).
7. **qti-editor cookbook entry:** installing plugins into a QTI editor.
