/** The subset of HTMLMediaElement that synchronization needs. */
export type MediaLike = {
  currentTime: number;
  playbackRate: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly seeking: boolean;
  readonly readyState: number;
  play: () => Promise<void> | void;
  pause: () => void;
};

export const HARD_SEEK_SECONDS = 0.25;
export const NUDGE_SECONDS = 0.04;
const MAX_NUDGE = 0.08;

const ignoreRejection = (result: Promise<void> | void) => {
  if (result) result.catch(() => undefined);
};

/**
 * Keeps muted camera videos locked to the master audio. The master is never
 * touched here, so camera work cannot interrupt the sound.
 */
export const syncFollowers = (master: MediaLike, followers: MediaLike[]): void => {
  const time = master.currentTime;
  for (const video of followers) {
    const pastEnd = Number.isFinite(video.duration) && time >= video.duration - 0.05;
    if (master.paused || pastEnd) {
      if (!video.paused) video.pause();
    } else if (video.paused) {
      ignoreRejection(video.play());
    }

    if (video.readyState < 1 || video.seeking || pastEnd) continue;
    const drift = video.currentTime - time;
    const size = Math.abs(drift);
    if (size > HARD_SEEK_SECONDS || (master.paused && size > NUDGE_SECONDS)) {
      video.currentTime = time;
      video.playbackRate = 1;
    } else if (size > NUDGE_SECONDS) {
      video.playbackRate = 1 - Math.max(-MAX_NUDGE, Math.min(MAX_NUDGE, drift));
    } else {
      video.playbackRate = 1;
    }
  }
};

/** Starts everything inside the caller's user gesture, as mobile browsers require. */
export const playAll = (master: MediaLike, followers: MediaLike[]): Promise<void> => {
  followers.forEach((video) => ignoreRejection(video.play()));
  return Promise.resolve(master.play());
};

export const pauseAll = (master: MediaLike, followers: MediaLike[]): void => {
  master.pause();
  followers.forEach((video) => video.pause());
};

export const seekAll = (master: MediaLike, followers: MediaLike[], seconds: number): void => {
  master.currentTime = seconds;
  followers.forEach((video) => {
    video.currentTime = seconds;
  });
};
