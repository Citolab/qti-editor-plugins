import type { Command, EditorState, Plugin, Transaction } from 'prosemirror-state';

/**
 * A named command a bundle exposes for key binding (D31).
 *
 * Hosts refer to it as `"<bundleId>.<actionName>"` to rebind or unbind it (D46).
 */
export interface PluginAction {
  readonly command: Command;
  /**
   * The default key, in `prosemirror-keymap` notation (e.g. `"Mod-Shift-h"`).
   * Leave it out for an action that ships unbound and that hosts bind themselves.
   */
  readonly key?: string;
}

/**
 * Actions keyed by action name. A name is unique within a bundle: it appears in
 * `actions` or in `authoringActions`, never both (D42).
 */
export type PluginActions = Readonly<Record<string, PluginAction>>;

/** What a warning is about, so hosts can choose their own (translated) message. */
export type PluginWarningCode =
  /** Two bundles bind the same key; the earlier bundle keeps it (D33). */
  | 'key-clash'
  /** `restore` received data it could not read and changed nothing (D49). */
  | 'restore-malformed'
  /** A host key override names a bundle or action that is not installed. */
  | 'unknown-override';

/** A problem a host may want to show to the user, e.g. as a toast. */
export interface PluginWarning {
  readonly code: PluginWarningCode;
  /** The bundle the warning is about. */
  readonly bundleId: string;
  /** An English description for logs and developer tools. Not meant to be shown to end users as-is. */
  readonly message: string;
}

/** Receives warnings. The host decides how, or whether, to show them. */
export type PluginWarningHandler = (warning: PluginWarning) => void;

/**
 * Saving and loading a bundle's state (D5, D29). The host decides whether and
 * where the serialized value is stored.
 *
 * Serialized state is unversioned: its shape may only change additively (D20).
 */
export interface PluginPersistence {
  /** Returns the plugin's state as a JSON-compatible value (D47). */
  serialize(state: EditorState): unknown;
  /**
   * Returns a transaction that replaces the plugin's state with `data` (D34, D35).
   * Build it with `createRestoreTransaction` so it stays out of undo history (D37).
   *
   * When `data` cannot be read, it returns a transaction that changes nothing and
   * reports a `restore-malformed` warning to `onWarning`. It never throws (D49).
   * Without `onWarning`, the warning goes to `console.warn` (D53).
   */
  restore(state: EditorState, data: unknown, onWarning?: PluginWarningHandler): Transaction;
}

/**
 * The unit a plugin's factory returns and `installPlugins` installs (D10, D23, D43).
 *
 * Behaviour (`plugins`, `actions`) is always installed. Authoring affordances
 * (`authoringPlugins`, `authoringActions`) are installed only with `authoring: true` (D24, D38).
 * A bundle cannot contribute schema (D26).
 */
export interface PluginBundle {
  /** Fixed per plugin, e.g. `"marker"`. A plugin can be installed once per editor (D44). */
  readonly id: string;
  readonly plugins?: readonly Plugin[];
  readonly authoringPlugins?: readonly Plugin[];
  readonly actions?: PluginActions;
  readonly authoringActions?: PluginActions;
  readonly persistence?: PluginPersistence;
}

/** Host overrides for action keys: a key string to rebind, `null` to unbind (D31, D46). */
export type PluginKeyOverrides = Readonly<Record<`${string}.${string}`, string | null>>;

/** Options for `installPlugins` (D12). */
export interface InstallPluginsOptions {
  /** Install authoring affordances as well as behaviour. Defaults to `false`. */
  readonly authoring?: boolean;
  /** Rebind or unbind actions by `"<bundleId>.<actionName>"`. */
  readonly keys?: PluginKeyOverrides;
  /** Receives install-time warnings such as key clashes (D33). Without it, warnings go to `console.warn` (D53). */
  readonly onWarning?: PluginWarningHandler;
}
