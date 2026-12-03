import { schema } from 'prosemirror-schema-basic';
import { EditorState, Plugin } from 'prosemirror-state';
import type { Command } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import type { PluginBundle, PluginWarning } from './bundle.js';
import { installPlugins } from './install.js';

// Fixtures ------------------------------------------------------------------

const calls: string[] = [];

/** A command that records its name, so tests can see which action a key ran. */
function recording(name: string): Command {
  return () => {
    calls.push(name);
    return true;
  };
}

const views: EditorView[] = [];

async function mountEditor(plugins: readonly Plugin[]): Promise<EditorView> {
  const place = document.createElement('div');
  document.body.append(place);
  const view = new EditorView(place, { state: EditorState.create({ schema, plugins: [...plugins] }) });
  views.push(view);
  await userEvent.click(page.elementLocator(view.dom));
  return view;
}

afterEach(() => {
  views.splice(0).forEach((view) => {
    view.dom.parentElement?.remove();
    view.destroy();
  });
  calls.length = 0;
  vi.restoreAllMocks();
});

const pressCtrl = (key: string) => userEvent.keyboard(`{Control>}${key}{/Control}`);

function collectWarnings(): { warnings: PluginWarning[]; onWarning: (w: PluginWarning) => void } {
  const warnings: PluginWarning[] = [];
  return { warnings, onWarning: (w) => warnings.push(w) };
}

// Plugin output and order ---------------------------------------------------

describe('installPlugins output', () => {
  const a1 = new Plugin({});
  const a2 = new Plugin({});
  const aAuthoring = new Plugin({});
  const b1 = new Plugin({});
  const bundles: PluginBundle[] = [
    { id: 'a', plugins: [a1, a2], authoringPlugins: [aAuthoring] },
    { id: 'b', plugins: [b1] },
  ];

  it('returns only behaviour plugins without authoring', () => {
    expect(installPlugins(bundles)).toEqual([a1, a2, b1]);
  });

  it('adds authoring plugins per bundle with authoring: true', () => {
    expect(installPlugins(bundles, { authoring: true })).toEqual([a1, a2, aAuthoring, b1]);
  });

  it('adds one keymap plugin last when any action is bound', () => {
    const result = installPlugins([
      { id: 'a', plugins: [a1], actions: { go: { command: recording('a.go'), key: 'Ctrl-1' } } },
      { id: 'b', plugins: [b1] },
    ]);

    expect(result).toHaveLength(3);
    expect(result.slice(0, 2)).toEqual([a1, b1]);
  });

  it('adds no keymap plugin when no action is bound', () => {
    expect(installPlugins([{ id: 'a', actions: { go: { command: recording('a.go') } } }])).toEqual([]);
  });
});

// Validation ----------------------------------------------------------------

describe('installPlugins validation', () => {
  it('throws on a duplicate bundle id', () => {
    expect(() => installPlugins([{ id: 'a' }, { id: 'a' }])).toThrow(/bundle id "a"/);
  });

  it('throws on an action name in both actions and authoringActions, even without authoring', () => {
    const bundle: PluginBundle = {
      id: 'a',
      actions: { go: { command: recording('a.go') } },
      authoringActions: { go: { command: recording('a.go2') } },
    };

    expect(() => installPlugins([bundle])).toThrow(/action "go" of bundle "a"/);
  });

  it('reports no warnings when it throws', () => {
    const { warnings, onWarning } = collectWarnings();

    expect(() =>
      installPlugins([{ id: 'a' }, { id: 'a' }], { keys: { 'x.y': null }, onWarning }),
    ).toThrow();
    expect(warnings).toEqual([]);
  });
});

// Key bindings --------------------------------------------------------------

describe('installPlugins key bindings', () => {
  it('runs an action on its default key', async () => {
    await mountEditor(installPlugins([{ id: 'a', actions: { go: { command: recording('a.go'), key: 'Ctrl-1' } } }]));

    await pressCtrl('1');

    expect(calls).toEqual(['a.go']);
  });

  it('binds authoring actions only with authoring: true', async () => {
    const bundle: PluginBundle = {
      id: 'a',
      authoringActions: { edit: { command: recording('a.edit'), key: 'Ctrl-1' } },
    };

    await mountEditor(installPlugins([bundle]));
    await pressCtrl('1');
    expect(calls).toEqual([]);

    await mountEditor(installPlugins([bundle], { authoring: true }));
    await pressCtrl('1');
    expect(calls).toEqual(['a.edit']);
  });

  it('rebinds an action through a host override', async () => {
    await mountEditor(
      installPlugins([{ id: 'a', actions: { go: { command: recording('a.go'), key: 'Ctrl-1' } } }], {
        keys: { 'a.go': 'Ctrl-2' },
      }),
    );

    await pressCtrl('1');
    await pressCtrl('2');

    expect(calls).toEqual(['a.go']);
  });

  it('unbinds an action with a null override', async () => {
    const result = installPlugins([{ id: 'a', actions: { go: { command: recording('a.go'), key: 'Ctrl-1' } } }], {
      keys: { 'a.go': null },
    });

    expect(result).toEqual([]);
  });

  it('binds an action without a default key only through an override', async () => {
    await mountEditor(
      installPlugins([{ id: 'a', actions: { go: { command: recording('a.go') } } }], { keys: { 'a.go': 'Ctrl-3' } }),
    );

    await pressCtrl('3');

    expect(calls).toEqual(['a.go']);
  });
});

// Clashes and warnings ------------------------------------------------------

describe('installPlugins clashes and warnings', () => {
  it('gives a clashing default key to the earlier bundle and warns about the later one', async () => {
    const { warnings, onWarning } = collectWarnings();

    await mountEditor(
      installPlugins(
        [
          { id: 'a', actions: { go: { command: recording('a.go'), key: 'Ctrl-1' } } },
          { id: 'b', actions: { go: { command: recording('b.go'), key: 'Ctrl-1' } } },
        ],
        { onWarning },
      ),
    );
    await pressCtrl('1');

    expect(calls).toEqual(['a.go']);
    expect(warnings).toEqual([expect.objectContaining({ code: 'key-clash', bundleId: 'b' })]);
    expect(warnings[0]?.message).toContain('"a.go"');
  });

  it('lets a host override win over an earlier bundle default', async () => {
    const { warnings, onWarning } = collectWarnings();

    await mountEditor(
      installPlugins(
        [
          { id: 'a', actions: { go: { command: recording('a.go'), key: 'Ctrl-1' } } },
          { id: 'b', actions: { go: { command: recording('b.go'), key: 'Ctrl-2' } } },
        ],
        { keys: { 'b.go': 'Ctrl-1' }, onWarning },
      ),
    );
    await pressCtrl('1');

    expect(calls).toEqual(['b.go']);
    expect(warnings).toEqual([expect.objectContaining({ code: 'key-clash', bundleId: 'a' })]);
  });

  it('gives a key two overrides claim to the earlier bundle', async () => {
    const { warnings, onWarning } = collectWarnings();

    await mountEditor(
      installPlugins(
        [
          { id: 'a', actions: { go: { command: recording('a.go') } } },
          { id: 'b', actions: { go: { command: recording('b.go') } } },
        ],
        { keys: { 'b.go': 'Ctrl-1', 'a.go': 'Ctrl-1' }, onWarning },
      ),
    );
    await pressCtrl('1');

    expect(calls).toEqual(['a.go']);
    expect(warnings).toEqual([expect.objectContaining({ code: 'key-clash', bundleId: 'b' })]);
  });

  it('warns about an override for an action that is not installed', () => {
    const { warnings, onWarning } = collectWarnings();

    installPlugins([{ id: 'a', actions: { go: { command: recording('a.go') } } }], {
      keys: { 'markr.toggle': 'Ctrl-1' },
      onWarning,
    });

    expect(warnings).toEqual([expect.objectContaining({ code: 'unknown-override', bundleId: 'markr' })]);
  });

  it('does not warn about an override for an authoring action when authoring is off', () => {
    const { warnings, onWarning } = collectWarnings();

    installPlugins([{ id: 'a', authoringActions: { edit: { command: recording('a.edit') } } }], {
      keys: { 'a.edit': 'Ctrl-1' },
      onWarning,
    });

    expect(warnings).toEqual([]);
  });

  it('falls back to console.warn without onWarning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    installPlugins([{ id: 'a' }], { keys: { 'x.y': 'Ctrl-1' } });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"x.y"'), expect.objectContaining({ code: 'unknown-override' }));
  });
});
