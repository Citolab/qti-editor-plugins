import type { PluginBundle } from '@citolab/prose-plugin-core';
import { defineBasicExtension } from 'prosekit/basic';
import { createEditor, defineKeymap, union } from 'prosekit/core';
import type { Editor, Extension } from 'prosekit/core';
import type { Command } from 'prosemirror-state';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { definePluginBundles } from './index.js';

const calls: string[] = [];

function recording(name: string): Command {
  return () => {
    calls.push(name);
    return true;
  };
}

const mounted: { editor: Editor; place: HTMLElement }[] = [];

async function mountEditor(extension: Extension): Promise<void> {
  const place = document.createElement('div');
  document.body.append(place);
  const editor = createEditor({ extension });
  // ProseKit mounts the view on `place` itself, so `place` is the editable element.
  editor.mount(place);
  mounted.push({ editor, place });
  await userEvent.click(page.elementLocator(place));
}

afterEach(() => {
  mounted.splice(0).forEach(({ editor, place }) => {
    editor.unmount();
    place.remove();
  });
  calls.length = 0;
});

const pressCtrl = (key: string) => userEvent.keyboard(`{Control>}${key}{/Control}`);

const marker: PluginBundle = {
  id: 'marker',
  actions: { next: { command: recording('marker.next'), key: 'Ctrl-1' } },
  authoringActions: { toggle: { command: recording('marker.toggle'), key: 'Ctrl-2' } },
};

describe('definePluginBundles', () => {
  it('runs bundle actions in a ProseKit editor', async () => {
    await mountEditor(union(defineBasicExtension(), definePluginBundles([marker])));

    await pressCtrl('1');

    expect(calls).toEqual(['marker.next']);
  });

  it('passes options through to installPlugins', async () => {
    await mountEditor(union(defineBasicExtension(), definePluginBundles([marker], { authoring: true })));

    await pressCtrl('2');

    expect(calls).toEqual(['marker.toggle']);
  });

  it("lets the host's keymap win even when the bundles come later in the union", async () => {
    await mountEditor(
      union(
        defineBasicExtension(),
        defineKeymap({ 'Ctrl-1': recording('host') }),
        definePluginBundles([marker]),
      ),
    );

    await pressCtrl('1');

    expect(calls).toEqual(['host']);
  });

  it('throws on a duplicate bundle id when called, before any editor exists', () => {
    expect(() => definePluginBundles([marker, marker])).toThrow(/bundle id "marker"/);
  });
});
