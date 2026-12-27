import { decodeSave } from './save.ts';
import type { Checkpoint, OpenSave } from './save.ts';

export const saveKey = 'meanwhile-warsaw-v1';
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;
type Guard = 'ready' | 'unavailable' | 'protected' | 'conflict';
export type SaveStatus = Exclude<Guard, 'ready'> | 'saved' | 'cancelled';

export function createSaveStorage(getStorage: () => StorageAccess) {
  let observed: string | null | undefined;
  let protectedSave = false;
  function load(): OpenSave {
    try {
      observed = getStorage().getItem(saveKey);
      const initial = decodeSave(observed);
      protectedSave = initial.kind === 'unsupported' || initial.kind === 'corrupt' ||
        initial.kind === 'repaired' && initial.replacementRequired;
      return initial;
    } catch {
      observed = undefined;
      return { kind: 'unavailable' };
    }
  }

  function guard(current: string | null): Guard {
    // Following an unreadable start, only a confirmed empty slot is safe to adopt.
    if (observed === undefined && current === null) observed = null;
    if (current !== observed) return 'conflict';
    return protectedSave ? 'protected' : 'ready';
  }

  function check(): Guard {
    try { return guard(getStorage().getItem(saveKey)); }
    catch { return 'unavailable'; }
  }

  function write(value: Checkpoint, confirmReplacement?: () => boolean): SaveStatus {
    try {
      const storage = getStorage();
      const current = storage.getItem(saveKey);
      const status = guard(current);
      if (confirmReplacement) {
        if (!confirmReplacement()) return 'cancelled';
        // The confirmation may have been open while another tab saved.
        if (storage.getItem(saveKey) !== current) return 'conflict';
      } else if (status !== 'ready') {
        return status;
      }
      const serialized = JSON.stringify(value);
      storage.setItem(saveKey, serialized);
      observed = serialized;
      protectedSave = false;
      return 'saved';
    } catch { return 'unavailable'; }
  }

  return { load, check, write };
}
