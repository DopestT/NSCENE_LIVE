import { isTake, Take } from './timeline';

export type KeyValueStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

export const takesKey = (ownerId: string): string => `nscene.director.v1:${ownerId}`;

/** Browser storage, or null where it is missing or blocked. */
export const browserStore = (): KeyValueStore | null => {
  try {
    return (globalThis as unknown as { localStorage?: KeyValueStore }).localStorage ?? null;
  } catch {
    return null;
  }
};

export const loadTakes = (store: KeyValueStore | null, ownerId: string): Take[] => {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(takesKey(ownerId)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isTake) : [];
  } catch {
    return [];
  }
};

const write = (store: KeyValueStore | null, ownerId: string, takes: Take[]): Take[] => {
  if (!store) throw new Error('Storage is unavailable in this browser.');
  store.setItem(takesKey(ownerId), JSON.stringify(takes));
  return takes;
};

export const saveTake = (store: KeyValueStore | null, ownerId: string, take: Take): Take[] =>
  write(store, ownerId, [take, ...loadTakes(store, ownerId).filter((item) => item.id !== take.id)]);

export const deleteTake = (store: KeyValueStore | null, ownerId: string, takeId: string): Take[] =>
  write(store, ownerId, loadTakes(store, ownerId).filter((item) => item.id !== takeId));
