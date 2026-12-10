import { MediaLike, pauseAll, playAll, seekAll, syncFollowers } from '../src/director/sync';

const media = (overrides: Partial<{ -readonly [K in keyof MediaLike]: MediaLike[K] }> = {}) => {
  const element = {
    currentTime: 0,
    playbackRate: 1,
    duration: 30,
    paused: false,
    seeking: false,
    readyState: 4,
    play: jest.fn(() => {
      element.paused = false;
      return Promise.resolve();
    }),
    pause: jest.fn(() => {
      element.paused = true;
    }),
    ...overrides,
  };
  return element;
};

describe('Director synchronization', () => {
  it('seeks large drift, nudges small drift and leaves the master alone', () => {
    const master = media({ currentTime: 10 });
    const far = media({ currentTime: 8 });
    const ahead = media({ currentTime: 10.1 });
    const behind = media({ currentTime: 9.9 });
    const close = media({ currentTime: 10.01, playbackRate: 1.05 });
    syncFollowers(master, [far, ahead, behind, close]);
    expect(far.currentTime).toBe(10);
    expect(ahead.playbackRate).toBeLessThan(1);
    expect(behind.playbackRate).toBeGreaterThan(1);
    expect(close.playbackRate).toBe(1);
    expect(master.currentTime).toBe(10);
    expect(master.pause).not.toHaveBeenCalled();
    expect(master.play).not.toHaveBeenCalled();
  });

  it('follows pause and resume, and never restarts a finished video', () => {
    const video = media({ currentTime: 5 });
    syncFollowers(media({ currentTime: 5, paused: true }), [video]);
    expect(video.paused).toBe(true);
    syncFollowers(media({ currentTime: 5 }), [video]);
    expect(video.paused).toBe(false);
    const finished = media({ currentTime: 30, paused: true });
    syncFollowers(media({ currentTime: 30 }), [finished]);
    expect(finished.play).not.toHaveBeenCalled();
  });

  it('does not stack seeks on a video that is still seeking', () => {
    const video = media({ currentTime: 1, seeking: true });
    syncFollowers(media({ currentTime: 10 }), [video]);
    expect(video.currentTime).toBe(1);
  });

  it('plays, seeks and pauses everything together', async () => {
    const master = media({ paused: true });
    const video = media({ paused: true });
    await playAll(master, [video]);
    seekAll(master, [video], 7);
    expect([master.currentTime, video.currentTime]).toEqual([7, 7]);
    pauseAll(master, [video]);
    expect(master.paused && video.paused).toBe(true);
  });
});
