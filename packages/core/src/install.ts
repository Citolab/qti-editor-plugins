import { keymap } from 'prosemirror-keymap';
import type { Command, Plugin } from 'prosemirror-state';

import type {
  InstallPluginsOptions,
  PluginActions,
  PluginBundle,
  PluginKeyOverrides,
  PluginWarning,
  PluginWarningHandler,
} from './bundle.js';

/** One action as `installPlugins` sees it, with the key it asks for after overrides. */
interface ActionBinding {
  /** `"<bundleId>.<actionName>"`, the name host overrides use (D46). */
  readonly name: string;
  readonly bundleId: string;
  readonly command: Command;
  readonly key: string | undefined;
  /** Whether `key` comes from a host override; overrides claim keys before defaults do. */
  readonly fromOverride: boolean;
}

/**
 * Turns bundles into the ProseMirror plugins a host installs (D12).
 *
 * Returns, for each bundle in order, its `plugins` and (with `authoring: true`) its
 * `authoringPlugins`, followed by one keymap plugin for every bound action (D31).
 * Hosts place the result after their own plugins, so their own keymap wins (D32).
 *
 * Throws, before returning anything, on a duplicate bundle id or a duplicate action
 * name within a bundle (D42, D50).
 */
export function installPlugins(
  bundles: readonly PluginBundle[],
  options: InstallPluginsOptions = {},
): Plugin[] {
  validateBundles(bundles);

  const authoring = options.authoring ?? false;
  const report = options.onWarning ?? warnToConsole;

  const bundlePlugins = bundles.flatMap((bundle) => [
    ...(bundle.plugins ?? []),
    ...(authoring ? (bundle.authoringPlugins ?? []) : []),
  ]);

  reportUnknownOverrides(bundles, options.keys ?? {}, report);
  const bindings = resolveKeys(collectBindings(bundles, authoring, options.keys ?? {}), report);

  return bindings.size === 0 ? bundlePlugins : [...bundlePlugins, keymap(Object.fromEntries(bindings))];
}

/** The D53 fallback when the host passes no `onWarning`. */
function warnToConsole(warning: PluginWarning): void {
  console.warn(`[${warning.bundleId}] ${warning.message}`, warning);
}

function validateBundles(bundles: readonly PluginBundle[]): void {
  const seen = new Set<string>();
  for (const bundle of bundles) {
    if (seen.has(bundle.id)) {
      throw new Error(`installPlugins: bundle id "${bundle.id}" is installed twice.`);
    }
    seen.add(bundle.id);

    const authoringNames = new Set(Object.keys(bundle.authoringActions ?? {}));
    const duplicate = Object.keys(bundle.actions ?? {}).find((name) => authoringNames.has(name));
    if (duplicate !== undefined) {
      throw new Error(
        `installPlugins: action "${duplicate}" of bundle "${bundle.id}" is in both actions and authoringActions.`,
      );
    }
  }
}

/**
 * Warns about overrides that name no action of any installed bundle. An override for an
 * authoring action is known even when `authoring` is off; it simply has nothing to bind.
 */
function reportUnknownOverrides(
  bundles: readonly PluginBundle[],
  overrides: PluginKeyOverrides,
  report: PluginWarningHandler,
): void {
  const known = new Set(
    bundles.flatMap((bundle) => [
      ...actionNames(bundle.id, bundle.actions),
      ...actionNames(bundle.id, bundle.authoringActions),
    ]),
  );
  for (const name of Object.keys(overrides)) {
    if (!known.has(name)) {
      report({
        code: 'unknown-override',
        bundleId: name.slice(0, name.indexOf('.')),
        message: `Key override "${name}" does not name an installed action.`,
      });
    }
  }
}

function actionNames(bundleId: string, actions: PluginActions | undefined): string[] {
  return Object.keys(actions ?? {}).map((action) => `${bundleId}.${action}`);
}

/** Every action that gets installed, in bundle order, with its key after host overrides. */
function collectBindings(
  bundles: readonly PluginBundle[],
  authoring: boolean,
  overrides: PluginKeyOverrides,
): ActionBinding[] {
  return bundles.flatMap((bundle) =>
    Object.entries({ ...bundle.actions, ...(authoring ? bundle.authoringActions : {}) }).map(
      ([action, { command, key }]): ActionBinding => {
        const name = `${bundle.id}.${action}`;
        const fromOverride = Object.prototype.hasOwnProperty.call(overrides, name);
        return {
          name,
          bundleId: bundle.id,
          command,
          key: fromOverride ? (overrides[name as keyof PluginKeyOverrides] ?? undefined) : key,
          fromOverride,
        };
      },
    ),
  );
}

/**
 * Gives each key to one action. Overrides claim keys first, so a host's explicit choice
 * beats any default; within each group the earlier bundle keeps the key (D33). Every
 * action that loses its key is reported as a clash.
 */
function resolveKeys(bindings: readonly ActionBinding[], report: PluginWarningHandler): Map<string, Command> {
  const ordered = [...bindings.filter((b) => b.fromOverride), ...bindings.filter((b) => !b.fromOverride)];
  const owners = new Map<string, ActionBinding>();

  for (const binding of ordered) {
    if (binding.key === undefined) continue;
    const owner = owners.get(binding.key);
    if (owner === undefined) {
      owners.set(binding.key, binding);
    } else {
      report({
        code: 'key-clash',
        bundleId: binding.bundleId,
        message: `Key "${binding.key}" of "${binding.name}" is already bound to "${owner.name}"; "${binding.name}" is left unbound.`,
      });
    }
  }

  return new Map([...owners].map(([key, binding]) => [key, binding.command]));
}
