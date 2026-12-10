export const CAMERAS = [
  { id: 'vocalist', label: 'VOCALIST' },
  { id: 'guitarist', label: 'GUITARIST' },
  { id: 'bassist', label: 'BASSIST' },
  { id: 'drummer', label: 'DRUMMER' },
] as const;

export type CameraId = (typeof CAMERAS)[number]['id'];

export const isCameraId = (value: unknown): value is CameraId =>
  CAMERAS.some((camera) => camera.id === value);

export type DirectorSong = {
  id: string;
  title: string;
  isTestMedia: boolean;
  audioUrl: string;
  videoUrls: Record<CameraId, string>;
};

/** Synthetic media from scripts/generate-director-test-media.sh. Replace only with authorized footage. */
export const testSong: DirectorSong = {
  id: 'nscene-test-session-1',
  title: 'Director Mode Test Session',
  isTestMedia: true,
  audioUrl: '/director/test/master.m4a',
  videoUrls: {
    vocalist: '/director/test/vocalist.mp4',
    guitarist: '/director/test/guitarist.mp4',
    bassist: '/director/test/bassist.mp4',
    drummer: '/director/test/drummer.mp4',
  },
};
