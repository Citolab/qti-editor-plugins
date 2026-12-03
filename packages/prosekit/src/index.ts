import { installPlugins } from '@citolab/prose-plugin-core';
import type { InstallPluginsOptions, PluginBundle } from '@citolab/prose-plugin-core';
import { definePlugin, Priority, withPriority } from 'prosekit/core';
import type { PlainExtension } from 'prosekit/core';

/**
 * Installs plugin bundles into a ProseKit editor (D12).
 *
 * Takes the same arguments as `installPlugins` and wraps its result at `Priority.low`,
 * so the host's own extensions, including its keymap, win wherever they are placed (D32).
 *
 * The bundles are installed when this is called, not when the editor is created: a
 * duplicate id throws here, and warnings are reported once.
 */
export function definePluginBundles(
  bundles: readonly PluginBundle[],
  options?: InstallPluginsOptions,
): PlainExtension {
  return withPriority(definePlugin(installPlugins(bundles, options)), Priority.low);
}
