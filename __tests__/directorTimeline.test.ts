import { deleteTake, KeyValueStore, loadTakes, saveTake, takesKey } from '../src/director/storage';
import { cameraAt, isTake, recordSelection, startTimeline, Take } from '../src/director/timeline';
import { parsePublicPath, routePath } from '../src/navigation/PublicNavigator';

const memoryStore = (): KeyValueStore => {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
};

const take = (id: string): Take => ({
  id,
  songId: 'song',
  createdAt: '2026-12-09T00:00:00.000Z',
  durationMs: 9000,
  events: [{ atMs: 0, camera: 'vocalist' }, { atMs: 2000, camera: 'drummer' }],
});

describe('Director timeline', () => {
  it('records selections and resolves the camera at any moment', () => {
    let events = startTimeline('vocalist');
    events = recordSelection(events, 2000.4, 'guitarist');
    events = recordSelection(events, 5000, 'drummer');
    expect(cameraAt(events, 0)).toBe('vocalist');
    expect(cameraAt(events, 1999)).toBe('vocalist');
    expect(cameraAt(events, 2000)).toBe('guitarist');
    expect(cameraAt(events, 60000)).toBe('drummer');
  });

  it('ignores repeat picks, replaces same-moment picks and rewrites later ones', () => {
    let events = recordSelection(startTimeline('vocalist'), 1000, 'vocalist');
    expect(events).toHaveLength(1);
    events = recordSelection(recordSelection(events, 0, 'bassist'), 3000, 'drummer');
    events = recordSelection(events, 3000, 'guitarist');
    expect(events).toEqual([{ atMs: 0, camera: 'bassist' }, { atMs: 3000, camera: 'guitarist' }]);
    expect(recordSelection(events, 1000, 'drummer')).toEqual([
      { atMs: 0, camera: 'bassist' },
      { atMs: 1000, camera: 'drummer' },
    ]);
  });

  it('rejects malformed takes', () => {
    expect(isTake(take('a'))).toBe(true);
    expect(isTake({ ...take('a'), events: [] })).toBe(false);
    expect(isTake({ ...take('a'), events: [{ atMs: 5, camera: 'vocalist' }] })).toBe(false);
    expect(isTake({ ...take('a'), events: [{ atMs: 0, camera: 'tambourine' }] })).toBe(false);
    expect(isTake(null)).toBe(false);
  });
});

describe('Director persistence', () => {
  it('keeps each user separate and survives reload', () => {
    const store = memoryStore();
    saveTake(store, 'user-1', take('a'));
    saveTake(store, 'user-1', take('b'));
    saveTake(store, 'user-1', take('a'));
    saveTake(store, 'user-2', take('c'));
    expect(loadTakes(store, 'user-1').map((item) => item.id)).toEqual(['a', 'b']);
    expect(loadTakes(store, 'user-2').map((item) => item.id)).toEqual(['c']);
    expect(deleteTake(store, 'user-1', 'a').map((item) => item.id)).toEqual(['b']);
  });

  it('tolerates corrupt data and reports blocked storage', () => {
    const store = memoryStore();
    store.setItem(takesKey('guest'), '{not json');
    expect(loadTakes(store, 'guest')).toEqual([]);
    expect(loadTakes(null, 'guest')).toEqual([]);
    expect(() => saveTake(null, 'guest', take('a'))).toThrow();
  });
});

describe('Director route', () => {
  it('is addressable at /director', () => {
    expect(parsePublicPath('/director')).toEqual({ kind: 'director' });
    expect(routePath({ kind: 'director' })).toBe('/director');
  });
});
