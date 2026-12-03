import { history, undoDepth } from 'prosemirror-history';
import { schema } from 'prosemirror-schema-basic';
import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createRestoreTransaction } from './restore.js';

function createState(): EditorState {
  return EditorState.create({ schema, plugins: [history()] });
}

describe('createRestoreTransaction', () => {
  it('marks the transaction to stay out of undo history', () => {
    const tr = createRestoreTransaction(createState());

    expect(tr.getMeta('addToHistory')).toBe(false);
  });

  it('changes nothing when returned as-is', () => {
    const state = createState();
    const next = state.apply(createRestoreTransaction(state));

    expect(next.doc.eq(state.doc)).toBe(true);
    expect(undoDepth(next)).toBe(0);
  });
});
