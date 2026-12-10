import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { CameraId, CAMERAS, DirectorSong, testSong } from '../director/song';
import { browserStore, deleteTake, KeyValueStore, loadTakes, saveTake } from '../director/storage';
import { MediaLike, pauseAll, playAll, seekAll, syncFollowers } from '../director/sync';
import {
  CameraEvent,
  cameraAt,
  formatClock,
  recordSelection,
  startTimeline,
  Take,
} from '../director/timeline';
import { theme } from '../theme';

type Mode = 'preview' | 'recording' | 'review' | 'replay';

export const DirectorStudio = ({
  ownerId,
  song = testSong,
  store = browserStore(),
}: {
  ownerId: string;
  song?: DirectorSong;
  store?: KeyValueStore | null;
}) => {
  const { width, height } = useWindowDimensions();
  const audio = useRef<MediaLike | null>(null);
  const videos = useRef<Partial<Record<CameraId, MediaLike>>>({});
  const timeline = useRef<CameraEvent[]>([]);
  const modeRef = useRef<Mode>('preview');
  const takeRef = useRef<Take | null>(null);

  const [mode, setModeState] = useState<Mode>('preview');
  const [camera, setCamera] = useState<CameraId>('vocalist');
  const [playing, setPlaying] = useState(false);
  const [timeMs, setTimeMs] = useState(0);
  const [lengthMs, setLengthMs] = useState(0);
  const [take, setTakeState] = useState<Take | null>(null);
  const [saved, setSaved] = useState<Take[]>(() => loadTakes(store, ownerId));
  const [message, setMessage] = useState('');

  const setMode = (next: Mode) => {
    modeRef.current = next;
    setModeState(next);
  };
  const setTake = (next: Take | null) => {
    takeRef.current = next;
    setTakeState(next);
  };

  const followers = () =>
    CAMERAS.map(({ id }) => videos.current[id]).filter((video): video is MediaLike => !!video);

  const finishRecording = useCallback((endMs: number) => {
    const durationMs = Math.round(endMs);
    if (durationMs <= 0) {
      setMode('preview');
      return;
    }
    const createdAt = new Date().toISOString();
    setTake({
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      songId: song.id,
      createdAt,
      durationMs,
      events: timeline.current.filter((event) => event.atMs < durationMs),
    });
    setMode('review');
  }, [song.id]);

  useEffect(() => {
    const timer = setInterval(() => {
      const master = audio.current;
      if (!master) return;
      const now = master.currentTime * 1000;
      const ended = Number.isFinite(master.duration) && master.currentTime >= master.duration - 0.02;
      const current = takeRef.current;

      if (modeRef.current === 'replay' && current) {
        setCamera(cameraAt(current.events, now));
        if (now >= current.durationMs && !master.paused) pauseAll(master, followers());
      }
      if (modeRef.current === 'recording' && ended) {
        pauseAll(master, followers());
        finishRecording(now);
      }

      syncFollowers(master, followers());
      setTimeMs(now);
      setPlaying(!master.paused);
      if (Number.isFinite(master.duration)) setLengthMs(master.duration * 1000);
    }, 50);
    return () => {
      clearInterval(timer);
      if (audio.current) pauseAll(audio.current, followers());
    };
  }, [finishRecording]);

  const start = () => {
    const master = audio.current;
    if (!master) return;
    setMessage('');
    playAll(master, followers()).catch(() => setMessage('Playback was blocked or failed. Tap play again.'));
  };

  const pause = () => {
    if (audio.current) pauseAll(audio.current, followers());
  };

  const seek = (ms: number) => {
    if (!audio.current) return;
    seekAll(audio.current, followers(), ms / 1000);
    setTimeMs(ms);
    if (mode === 'replay' && take) setCamera(cameraAt(take.events, ms));
  };

  const selectCamera = (next: CameraId) => {
    if (mode === 'replay') return;
    setCamera(next);
    if (mode === 'recording' && audio.current) {
      timeline.current = recordSelection(timeline.current, audio.current.currentTime * 1000, next);
    }
  };

  const record = () => {
    pause();
    seek(0);
    setTake(null);
    timeline.current = startTimeline(camera);
    setMode('recording');
    start();
  };

  const finish = () => {
    const now = (audio.current?.currentTime ?? 0) * 1000;
    pause();
    finishRecording(now);
  };

  const replay = (target: Take) => {
    pause();
    setTake(target);
    setMode('replay');
    if (audio.current) seekAll(audio.current, followers(), 0);
    setTimeMs(0);
    setCamera(cameraAt(target.events, 0));
    start();
  };

  const togglePlay = () => {
    if (playing) return pause();
    if (mode === 'replay' && take && timeMs >= take.durationMs) seek(0);
    start();
  };

  const exit = () => {
    pause();
    setTake(null);
    setMode('preview');
  };

  const save = () => {
    if (!take) return;
    try {
      setSaved(saveTake(store, ownerId, take));
      setMessage('Saved to this browser.');
    } catch {
      setMessage('Could not save. Browser storage is full or blocked.');
    }
  };

  const remove = (takeId: string) => {
    try {
      setSaved(deleteTake(store, ownerId, takeId));
      if (take?.id === takeId) exit();
    } catch {
      setMessage('Could not delete. Browser storage is blocked.');
    }
  };

  const mediaRef = (assign: (element: MediaLike | null) => void) => (element: unknown) => {
    assign(element as MediaLike | null);
  };

  const mine = saved.filter((item) => item.songId === song.id);
  const endMs = mode === 'replay' && take ? take.durationMs : lengthMs;
  const isSaved = !!take && saved.some((item) => item.id === take.id);
  // Opening a saved cut replaces the current one, so an unsaved cut must be saved or discarded first.
  const unsaved = !!take && !isSaved;
  // Keeps the stage and camera buttons on screen together on landscape phones.
  const stageMaxWidth = Math.max(320, ((height - 250) * 16) / 9);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, width < 600 && styles.contentNarrow]}>
      <Text style={styles.eyebrow}>DIRECTOR MODE</Text>
      <Text style={styles.title}>{song.title}</Text>
      <Text style={styles.copy}>Cut your own music video. The song keeps playing while you switch cameras.</Text>

      <View style={[styles.column, { maxWidth: stageMaxWidth }]}>
        <View style={styles.stage} testID="director-stage">
          {CAMERAS.map(({ id, label }) => React.createElement('video' as never, {
            key: id,
            ref: mediaRef((element) => {
              if (element) videos.current[id] = element;
              else delete videos.current[id];
            }),
            src: song.videoUrls[id],
            muted: true,
            playsInline: true,
            preload: 'auto',
            'data-camera': id,
            'aria-label': `${label} camera`,
            'aria-hidden': id !== camera,
            onError: () => setMessage(`The ${label.toLowerCase()} camera failed to load.`),
            style: {
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: id === camera ? 1 : 0,
            },
          }))}
          {song.isTestMedia ? <Text style={styles.testBadge}>TEST MEDIA</Text> : null}
          {mode === 'recording' ? <Text style={styles.recBadge}>REC</Text> : null}
        </View>
        {React.createElement('audio' as never, {
          ref: mediaRef((element) => {
            audio.current = element;
          }),
          src: song.audioUrl,
          preload: 'auto',
          onError: () => setMessage('The master audio failed to load.'),
        })}

        <View style={styles.cameraRow}>
          {CAMERAS.map(({ id, label }) => (
            <TouchableOpacity
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${label.toLowerCase()} camera`}
              accessibilityState={{ selected: id === camera, disabled: mode === 'replay' }}
              disabled={mode === 'replay'}
              style={[styles.cameraButton, id === camera && styles.cameraButtonActive]}
              onPress={() => selectCamera(id)}
            >
              <Text numberOfLines={1} style={[styles.cameraText, id === camera && styles.cameraTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.transport}>
          <Button label={playing ? 'PAUSE' : 'PLAY'} onPress={togglePlay} />
          <Text style={styles.clock}>{formatClock(timeMs)} / {formatClock(endMs)}</Text>
          {React.createElement('input' as never, {
            type: 'range',
            min: 0,
            max: Math.round(endMs) || 1,
            value: Math.min(Math.round(timeMs), Math.round(endMs) || 1),
            disabled: mode === 'recording' || !endMs,
            'aria-label': 'Seek',
            onChange: (event: { target: { value: string } }) => seek(Number(event.target.value)),
            style: { flex: 1, minWidth: 120, height: 32, accentColor: theme.colors.signalBlue },
          })}
        </View>

        <View style={styles.actions}>
          {mode === 'preview' ? <Button primary label="RECORD MY CUT" onPress={record} /> : null}
          {mode === 'recording' ? <Button primary label="FINISH CUT" onPress={finish} /> : null}
          {mode === 'review' && take ? (
            <>
              <Button primary label="REPLAY" onPress={() => replay(take)} />
              <Button label={isSaved ? 'SAVED' : 'SAVE'} onPress={save} />
              <Button label="RECORD AGAIN" onPress={record} />
              <Button label={isSaved ? 'DONE' : 'DISCARD'} onPress={exit} />
            </>
          ) : null}
          {mode === 'replay' && take ? (
            <>
              {isSaved ? null : <Button primary label="SAVE" onPress={save} />}
              <Button label="EXIT REPLAY" onPress={exit} />
            </>
          ) : null}
        </View>
        {message ? <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text> : null}

        <Text style={styles.section}>MY MUSIC VIDEOS</Text>
        {mine.length === 0 ? (
          <Text style={styles.copy}>Nothing saved yet. Saved cuts stay in this browser on this device.</Text>
        ) : mine.map((item, index) => (
          <View key={item.id} style={styles.savedRow}>
            <Text style={styles.savedText}>
              Cut {mine.length - index} · {formatClock(item.durationMs)} · {item.events.length - 1} switches
            </Text>
            <Button
              label="PLAY CUT"
              disabled={mode === 'recording' || unsaved}
              onPress={() => replay(item)}
            />
            <Button label="DELETE" disabled={mode === 'recording'} onPress={() => remove(item.id)} />
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const Button = ({
  label,
  onPress,
  primary,
  disabled,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) => (
  <TouchableOpacity
    accessibilityRole="button"
    accessibilityLabel={label}
    disabled={disabled}
    style={[styles.button, primary && styles.buttonPrimary, disabled && styles.buttonDisabled]}
    onPress={onPress}
  >
    <Text style={[styles.buttonText, primary && styles.buttonTextPrimary]}>{label}</Text>
  </TouchableOpacity>
);

export const DirectorScreen = () => {
  const { user } = useAuth();
  const ownerId = user?.id ? `user-${user.id}` : 'guest';

  if (Platform.OS !== 'web') {
    return (
      <View style={styles.screen}>
        <Text style={[styles.copy, styles.nativeNotice]}>
          Director Mode is available on nscene.live in a web browser. The app version is not built yet.
        </Text>
      </View>
    );
  }

  // Remounting on account change keeps one person's cuts out of another's session.
  return <DirectorStudio key={ownerId} ownerId={ownerId} />;
};

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', backgroundColor: theme.colors.base },
  content: { width: '100%', maxWidth: 1100, alignSelf: 'center', alignItems: 'center', padding: 24, paddingBottom: 72 },
  contentNarrow: { paddingHorizontal: 12, paddingTop: 12 },
  column: { width: '100%' },
  eyebrow: { color: theme.colors.signalBlue, fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  title: { color: theme.colors.textPrimary, fontSize: 24, fontWeight: '800', textAlign: 'center', marginTop: 4 },
  copy: { color: theme.colors.textSecondary, fontSize: 13, lineHeight: 19, textAlign: 'center', marginVertical: 8 },
  nativeNotice: { padding: 32 },
  stage: {
    width: '100%',
    aspectRatio: 16 / 9,
    overflow: 'hidden',
    borderRadius: theme.borderRadius.large,
    backgroundColor: '#000000',
  },
  testBadge: {
    position: 'absolute', top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 4,
    backgroundColor: '#000000', color: theme.colors.signalBlue, fontSize: 10, fontWeight: '800',
  },
  recBadge: {
    position: 'absolute', top: 8, right: 8, paddingHorizontal: 8, paddingVertical: 4,
    backgroundColor: theme.colors.liveRed, color: theme.colors.textPrimary, fontSize: 10, fontWeight: '800',
  },
  cameraRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  cameraButton: {
    flex: 1, minWidth: 0, minHeight: 52, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: theme.colors.borderGray, borderRadius: theme.borderRadius.medium,
  },
  cameraButtonActive: { backgroundColor: theme.colors.signalBlue, borderColor: theme.colors.signalBlue },
  cameraText: { color: theme.colors.textPrimary, fontSize: 11, fontWeight: '800' },
  cameraTextActive: { color: theme.colors.base },
  transport: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 12 },
  clock: { color: theme.colors.textSecondary, fontSize: 13, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12 },
  button: {
    minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16,
    borderWidth: 1, borderColor: theme.colors.borderGray, borderRadius: 999,
  },
  buttonPrimary: { backgroundColor: theme.colors.signalBlue, borderColor: theme.colors.signalBlue },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: theme.colors.textPrimary, fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  buttonTextPrimary: { color: theme.colors.base },
  message: { color: theme.colors.warning, textAlign: 'center', marginTop: 10 },
  section: { color: theme.colors.textTertiary, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 28 },
  savedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 },
  savedText: { flexGrow: 1, color: theme.colors.textPrimary, fontSize: 13 },
});
