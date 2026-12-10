import { CameraId, isCameraId } from './song';

export type CameraEvent = { atMs: number; camera: CameraId };

/** A user's cut of a song: camera choices against the master audio clock. */
export type Take = {
  id: string;
  songId: string;
  createdAt: string;
  durationMs: number;
  events: CameraEvent[];
};

export const startTimeline = (camera: CameraId): CameraEvent[] => [{ atMs: 0, camera }];

/** Adds a selection at `atMs`, replacing any selections at or after that moment. */
export const recordSelection = (
  events: CameraEvent[],
  atMs: number,
  camera: CameraId,
): CameraEvent[] => {
  const time = Math.max(0, Math.round(atMs));
  const kept = events.filter((event) => event.atMs < time);
  if (kept.length && kept[kept.length - 1].camera === camera) return kept;
  return [...kept, { atMs: time, camera }];
};

export const cameraAt = (events: CameraEvent[], atMs: number): CameraId => {
  let camera = events[0].camera;
  for (const event of events) {
    if (event.atMs > atMs) break;
    camera = event.camera;
  }
  return camera;
};

export const isTake = (value: unknown): value is Take => {
  const take = value as Take | null;
  if (!take || typeof take !== 'object') return false;
  if (typeof take.id !== 'string' || typeof take.songId !== 'string') return false;
  if (typeof take.createdAt !== 'string') return false;
  if (!Number.isFinite(take.durationMs) || take.durationMs <= 0) return false;
  if (!Array.isArray(take.events) || take.events.length === 0) return false;
  return take.events.every((event, index) =>
    !!event
    && isCameraId(event.camera)
    && Number.isFinite(event.atMs)
    && (index === 0 ? event.atMs === 0 : event.atMs > take.events[index - 1].atMs));
};

export const formatClock = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};
