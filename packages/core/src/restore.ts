import type { EditorState, Transaction } from 'prosemirror-state';

/**
 * Starts a restore transaction that stays out of undo history (D37).
 *
 * A plugin's `restore` adds its own meta to the result. Returned as-is, it is
 * the transaction that changes nothing, for malformed data (D49).
 */
export function createRestoreTransaction(state: EditorState): Transaction {
  return state.tr.setMeta('addToHistory', false);
}
