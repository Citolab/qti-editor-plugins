---
"@citolab/prose-plugin-core": minor
"@citolab/prose-plugin-prosekit": minor
---

First API for plugin bundles.

`@citolab/prose-plugin-core` adds the `PluginBundle` contract (behaviour and authoring plugins, key-bound actions, optional `serialize` / `restore`), `installPlugins(bundles, { authoring, keys, onWarning })` to turn bundles into ProseMirror plugins with one keymap, and `createRestoreTransaction` for restores that stay out of undo history. It now has `prosemirror-keymap` as a peer dependency.

`@citolab/prose-plugin-prosekit` adds `definePluginBundles(bundles, options)`, which installs bundles into a ProseKit editor at `Priority.low` so the host's own keymap wins.
