import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import { AudienceLevelId } from '../types';

export interface ActiveTrack {
  id: string;
  title: string;
  series: string;
  courseId?: string;
  category?: string;
  level?: string;
  levelId?: AudienceLevelId;
  audioUrl: string;
  duration?: string;
}

export interface LastPlayedRecord {
  track: ActiveTrack;
  position: number;
  duration: number;
  updatedAt: number;
}

const LAST_PLAYED_STORAGE_KEY = 'ibnbaydoah_last_played_v1';

function readLastPlayed(): LastPlayedRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_PLAYED_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastPlayedRecord>;
    if (!parsed?.track?.id || !parsed?.track?.audioUrl) return null;
    return {
      track: parsed.track,
      position:
        typeof parsed.position === 'number' && Number.isFinite(parsed.position) && parsed.position >= 0
          ? parsed.position
          : 0,
      duration:
        typeof parsed.duration === 'number' && Number.isFinite(parsed.duration) && parsed.duration > 0
          ? parsed.duration
          : 0,
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

function writeLastPlayed(record: LastPlayedRecord | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!record) {
      window.localStorage.removeItem(LAST_PLAYED_STORAGE_KEY);
    } else {
      window.localStorage.setItem(LAST_PLAYED_STORAGE_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

interface AudioContextType {
  currentTrack: ActiveTrack | null;
  lastPlayed: LastPlayedRecord | null;
  queue: ActiveTrack[];
  queueIndex: number;
  hasNext: boolean;
  hasPrev: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  volume: number;
  isMuted: boolean;
  isLoading: boolean;
  audioError: string | null;
  playTrack: (track: ActiveTrack) => void;
  playQueue: (tracks: ActiveTrack[], startIndex?: number) => void;
  resumeLastPlayed: (courseTracks?: ActiveTrack[]) => void;
  clearLastPlayed: () => void;
  playNext: () => void;
  playPrev: () => void;
  togglePlay: () => void;
  pause: () => void;
  resume: () => void;
  seek: (time: number) => void;
  skip: (seconds: number) => void;
  setRate: (rate: number) => void;
  setAudioVolume: (volume: number) => void;
  toggleMute: () => void;
  closePlayer: () => void;
  retryTrack: () => void;
  clearError: () => void;
}

const AudioContext = createContext<AudioContextType | undefined>(undefined);

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'AbortError';
}

function isNotAllowedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'NotAllowedError';
}

function getRealMediaErrorMessage(audio: HTMLAudioElement): string | null {
  const err = audio.error;
  if (!err) return null;
  // Code 1 = MEDIA_ERR_ABORTED (user switched tracks / cancelled load — not a real failure)
  if (err.code === 1) return null;
  if (err.code === 2) {
    return err.message
      ? `خطأ في الشبكة أثناء تحميل الصوت (${err.message})`
      : 'حدث خطأ في شبكة الاتصال أثناء تحميل الملف الصوتي.';
  }
  if (err.code === 3) {
    return err.message
      ? `تعذر فك تشفير الملف الصوتي (${err.message})`
      : 'تعذر فك تشفير الملف الصوتي أو التنسيق غير مدعوم.';
  }
  if (err.code === 4) {
    return err.message
      ? `المصدر الصوتي غير مدعوم أو غير متاح (${err.message})`
      : 'الملف الصوتي غير متاح أو التنسيق غير مدعوم.';
  }
  return err.message || 'تعذر تشغيل الملف الصوتي.';
}

function getFiniteDuration(audio: HTMLAudioElement, fallback: number): number {
  if (typeof audio.duration === 'number' && Number.isFinite(audio.duration) && audio.duration > 0) {
    return audio.duration;
  }
  if (Number.isFinite(fallback) && fallback > 0) {
    return fallback;
  }
  return 0;
}

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentTrack, setCurrentTrack] = useState<ActiveTrack | null>(null);
  const [lastPlayed, setLastPlayed] = useState<LastPlayedRecord | null>(() => readLastPlayed());
  const [queue, setQueue] = useState<ActiveTrack[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [volume, setVolume] = useState<number>(0.9);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Single HTMLAudioElement for the entire app, created once in a mount-only effect.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentTrackRef = useRef<ActiveTrack | null>(null);
  const lastPlayedRef = useRef<LastPlayedRecord | null>(lastPlayed);
  const queueRef = useRef<ActiveTrack[]>([]);
  const queueIndexRef = useRef<number>(0);
  const durationRef = useRef<number>(0);
  const playbackRateRef = useRef<number>(1);
  const volumeRef = useRef<number>(0.9);
  const isMutedRef = useRef<boolean>(false);
  // Monotonic sequence id so stale play() promises never clobber newer track state.
  const playSeqRef = useRef<number>(0);
  const isClosingRef = useRef<boolean>(false);
  // Track the exact URL currently loaded into audio.src to avoid redundant reloads.
  const loadedSrcRef = useRef<string>('');
  // Pending resume seek applied once metadata loads on a freshly assigned src.
  const pendingSeekRef = useRef<number | null>(null);
  const lastSavedAtRef = useRef<number>(0);

  const persistProgress = useCallback(
    (track: ActiveTrack | null, position: number, dur: number, force = false) => {
      if (!track || !track.id || !track.audioUrl) return;
      const now = Date.now();
      if (!force && now - lastSavedAtRef.current < 3000) return;
      lastSavedAtRef.current = now;
      const safePos = Number.isFinite(position) && position >= 0 ? Math.floor(position) : 0;
      const safeDur = Number.isFinite(dur) && dur > 0 ? Math.floor(dur) : 0;
      const record: LastPlayedRecord = {
        track,
        position: safePos,
        duration: safeDur,
        updatedAt: now,
      };
      lastPlayedRef.current = record;
      setLastPlayed(record);
      writeLastPlayed(record);
    },
    []
  );

  const clearLastPlayed = useCallback(() => {
    lastPlayedRef.current = null;
    setLastPlayed(null);
    writeLastPlayed(null);
  }, []);

  const clearError = useCallback(() => {
    setAudioError(null);
  }, []);

  const attemptPlay = useCallback((audio: HTMLAudioElement, seq: number) => {
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (seq !== playSeqRef.current) return;
          setIsPlaying(true);
          setIsLoading(false);
          setAudioError(null);
        })
        .catch((err: unknown) => {
          // Silently ignore AbortError (interrupted by track switch, load(), or pause())
          // and ignore rejections from superseded play requests.
          if (isAbortError(err) || seq !== playSeqRef.current) {
            return;
          }
          setIsLoading(false);
          setIsPlaying(false);
          if (isNotAllowedError(err)) {
            setAudioError('اضغط زر التشغيل لبدء الاستماع');
            return;
          }
          const mediaMsg = getRealMediaErrorMessage(audio);
          if (mediaMsg) {
            setAudioError(mediaMsg);
          } else if (err instanceof Error && err.message) {
            setAudioError(err.message);
          }
        });
    }
  }, []);

  const skip = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const dur = getFiniteDuration(audio, durationRef.current);
      const target = audio.currentTime + seconds;
      const newTime = dur > 0 ? Math.min(Math.max(target, 0), dur) : Math.max(target, 0);
      if (Number.isFinite(newTime)) {
        audio.currentTime = newTime;
        setCurrentTime(newTime);
        persistProgress(currentTrackRef.current, newTime, dur, true);
      }
    },
    [persistProgress]
  );

  const loadAndStartTrack = useCallback(
    (track: ActiveTrack, options?: { forceReload?: boolean; startAt?: number }) => {
      const audio = audioRef.current;
      if (!audio) return;

      isClosingRef.current = false;
      const seq = ++playSeqRef.current;
      const desiredStart =
        typeof options?.startAt === 'number' && Number.isFinite(options.startAt) && options.startAt > 0
          ? options.startAt
          : 0;

      setAudioError(null);
      setCurrentTrack(track);
      currentTrackRef.current = track;
      setIsLoading(true);

      const urlChanged = loadedSrcRef.current !== track.audioUrl;
      if (urlChanged || options?.forceReload) {
        pendingSeekRef.current = desiredStart > 0 ? desiredStart : null;
        setCurrentTime(desiredStart);
        setDuration(0);
        durationRef.current = 0;
        loadedSrcRef.current = track.audioUrl;
        audio.src = track.audioUrl;
        audio.load();
      } else if (desiredStart > 0) {
        try {
          audio.currentTime = desiredStart;
          setCurrentTime(desiredStart);
        } catch {
          pendingSeekRef.current = desiredStart;
        }
      }

      persistProgress(
        track,
        desiredStart,
        urlChanged ? 0 : durationRef.current,
        true
      );

      audio.playbackRate = playbackRateRef.current;
      audio.volume = isMutedRef.current ? 0 : volumeRef.current;

      if (typeof window !== 'undefined' && 'mediaSession' in navigator) {
        try {
          const speakerName = 'أبو سعيد مسعود ابن بيضاء';
          const courseName = track.series?.trim() || '';
          const hasDistinctCourse =
            courseName.length > 0 && courseName !== track.title.trim();

          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: hasDistinctCourse
              ? `${courseName} • ${speakerName}`
              : speakerName,
            album: courseName || 'الشروح الصوتية',
          });
        } catch {
          // Ignore MediaSession metadata errors on unsupported browsers
        }
      }

      attemptPlay(audio, seq);
    },
    [attemptPlay, persistProgress]
  );

  const playNext = useCallback(() => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (idx + 1 < q.length && q[idx + 1]) {
      const nextIdx = idx + 1;
      setQueueIndex(nextIdx);
      queueIndexRef.current = nextIdx;
      loadAndStartTrack(q[nextIdx]);
    }
  }, [loadAndStartTrack]);

  const playPrev = useCallback(() => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (idx - 1 >= 0 && q[idx - 1]) {
      const prevIdx = idx - 1;
      setQueueIndex(prevIdx);
      queueIndexRef.current = prevIdx;
      loadAndStartTrack(q[prevIdx]);
    }
  }, [loadAndStartTrack]);

  // Create the single HTMLAudioElement once on mount and never recreate it on state changes.
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const applyPendingSeek = () => {
      const target = pendingSeekRef.current;
      if (target === null) return;
      const dur = getFiniteDuration(audio, durationRef.current);
      if (audio.readyState < 1 && dur === 0) return;
      const clamped = dur > 0 ? Math.min(Math.max(target, 0), Math.max(dur - 1, 0)) : target;
      try {
        audio.currentTime = clamped;
        setCurrentTime(clamped);
        pendingSeekRef.current = null;
      } catch {
        // Retry once more on canplay if browser wasn't seekable yet
      }
    };

    const onTimeUpdate = () => {
      if (isClosingRef.current) return;
      setCurrentTime(audio.currentTime);
      if (pendingSeekRef.current === null && currentTrackRef.current) {
        persistProgress(
          currentTrackRef.current,
          audio.currentTime,
          getFiniteDuration(audio, durationRef.current),
          false
        );
      }
    };

    const onLoadedMetadata = () => {
      if (isClosingRef.current) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        durationRef.current = audio.duration;
        setDuration(audio.duration);
      }
      applyPendingSeek();
      setIsLoading(false);
      setAudioError(null);
    };

    const onDurationChange = () => {
      if (isClosingRef.current) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        durationRef.current = audio.duration;
        setDuration(audio.duration);
      }
    };

    const onCanPlay = () => {
      if (isClosingRef.current) return;
      applyPendingSeek();
      setIsLoading(false);
    };

    const onWaiting = () => {
      if (isClosingRef.current) return;
      setIsLoading(true);
    };

    const onPlaying = () => {
      if (isClosingRef.current) return;
      setIsLoading(false);
      setIsPlaying(true);
      setAudioError(null);
    };

    const onPause = () => {
      setIsPlaying(false);
      if (!isClosingRef.current && currentTrackRef.current) {
        persistProgress(
          currentTrackRef.current,
          audio.currentTime,
          getFiniteDuration(audio, durationRef.current),
          true
        );
      }
    };

    const onEnded = () => {
      const q = queueRef.current;
      const idx = queueIndexRef.current;
      if (idx + 1 < q.length && q[idx + 1]) {
        const nextIdx = idx + 1;
        setQueueIndex(nextIdx);
        queueIndexRef.current = nextIdx;
        loadAndStartTrack(q[nextIdx]);
      } else {
        setIsPlaying(false);
        setCurrentTime(0);
        if (currentTrackRef.current) {
          persistProgress(
            currentTrackRef.current,
            0,
            getFiniteDuration(audio, durationRef.current),
            true
          );
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && currentTrackRef.current && !isClosingRef.current) {
        persistProgress(
          currentTrackRef.current,
          audio.currentTime,
          getFiniteDuration(audio, durationRef.current),
          true
        );
      }
    };

    const onError = () => {
      // Ignore empty-src errors triggered when clearing/closing the player or aborted loads.
      if (isClosingRef.current || !audio.getAttribute('src') || !loadedSrcRef.current) {
        return;
      }
      const msg = getRealMediaErrorMessage(audio);
      if (!msg) {
        return;
      }
      setIsLoading(false);
      setIsPlaying(false);
      setAudioError(msg);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (typeof window !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => {
          if (!loadedSrcRef.current) return;
          const seq = ++playSeqRef.current;
          attemptPlay(audio, seq);
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          playSeqRef.current += 1;
          audio.pause();
          setIsPlaying(false);
        });
        navigator.mediaSession.setActionHandler('seekbackward', () => skip(-15));
        navigator.mediaSession.setActionHandler('seekforward', () => skip(15));
        navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
        navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
      } catch {
        // Ignore unsupported MediaSession action errors
      }
    }

    return () => {
      if (currentTrackRef.current && !isClosingRef.current) {
        persistProgress(
          currentTrackRef.current,
          audio.currentTime,
          getFiniteDuration(audio, durationRef.current),
          true
        );
      }
      isClosingRef.current = true;
      playSeqRef.current += 1;
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      audio.removeAttribute('src');
      audioRef.current = null;
      loadedSrcRef.current = '';
    };
  }, [attemptPlay, loadAndStartTrack, persistProgress, playNext, playPrev, skip]);

  const playTrack = useCallback(
    (track: ActiveTrack) => {
      const audio = audioRef.current;
      if (!audio) return;

      setAudioError(null);

      if (currentTrackRef.current?.id === track.id && loadedSrcRef.current === track.audioUrl) {
        if (audio.paused) {
          const seq = ++playSeqRef.current;
          setIsLoading(audio.readyState < 2);
          attemptPlay(audio, seq);
        } else {
          playSeqRef.current += 1;
          audio.pause();
          setIsPlaying(false);
        }
        return;
      }

      setQueue([track]);
      queueRef.current = [track];
      setQueueIndex(0);
      queueIndexRef.current = 0;
      loadAndStartTrack(track);
    },
    [attemptPlay, loadAndStartTrack]
  );

  const playQueue = useCallback(
    (tracks: ActiveTrack[], startIndex: number = 0) => {
      const audio = audioRef.current;
      if (!tracks || tracks.length === 0 || !audio) return;
      const safeIdx = Math.min(Math.max(0, startIndex), tracks.length - 1);
      const targetTrack = tracks[safeIdx];

      if (
        currentTrackRef.current?.id === targetTrack.id &&
        loadedSrcRef.current === targetTrack.audioUrl
      ) {
        setQueue(tracks);
        queueRef.current = tracks;
        setQueueIndex(safeIdx);
        queueIndexRef.current = safeIdx;
        if (audio.paused) {
          const seq = ++playSeqRef.current;
          setAudioError(null);
          setIsLoading(audio.readyState < 2);
          attemptPlay(audio, seq);
        } else {
          playSeqRef.current += 1;
          audio.pause();
          setIsPlaying(false);
        }
        return;
      }

      setQueue(tracks);
      queueRef.current = tracks;
      setQueueIndex(safeIdx);
      queueIndexRef.current = safeIdx;
      loadAndStartTrack(targetTrack);
    },
    [attemptPlay, loadAndStartTrack]
  );

  const resumeLastPlayed = useCallback(
    (courseTracks?: ActiveTrack[]) => {
      const saved = lastPlayedRef.current;
      const audio = audioRef.current;
      if (!saved || !audio) return;

      const target = saved.track;
      const matchingQueue =
        courseTracks && courseTracks.length > 0 ? courseTracks : [target];
      const matchIdx = matchingQueue.findIndex(
        (t) => t.id === target.id || t.audioUrl === target.audioUrl
      );
      const safeIdx = matchIdx >= 0 ? matchIdx : 0;

      // If this exact track is already loaded in the audio element, just toggle play/pause.
      if (
        currentTrackRef.current?.id === target.id &&
        loadedSrcRef.current === target.audioUrl &&
        audio.getAttribute('src')
      ) {
        if (audio.paused) {
          const seq = ++playSeqRef.current;
          setAudioError(null);
          setIsLoading(audio.readyState < 2);
          attemptPlay(audio, seq);
        } else {
          playSeqRef.current += 1;
          audio.pause();
          setIsPlaying(false);
        }
        return;
      }

      setQueue(matchingQueue);
      queueRef.current = matchingQueue;
      setQueueIndex(safeIdx);
      queueIndexRef.current = safeIdx;

      const shouldResumeAtSaved =
        saved.position > 2 &&
        (saved.duration === 0 || saved.position < saved.duration - 5);
      loadAndStartTrack(matchIdx >= 0 ? matchingQueue[safeIdx] : target, {
        startAt: shouldResumeAtSaved ? saved.position : 0,
      });
    },
    [attemptPlay, loadAndStartTrack]
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    const track = currentTrackRef.current;
    if (!audio || !track) return;

    setAudioError(null);
    if (!audio.paused) {
      playSeqRef.current += 1;
      audio.pause();
      setIsPlaying(false);
      return;
    }

    if (loadedSrcRef.current !== track.audioUrl || !audio.getAttribute('src')) {
      loadAndStartTrack(track, { forceReload: true });
      return;
    }

    const seq = ++playSeqRef.current;
    setIsLoading(audio.readyState < 2);
    attemptPlay(audio, seq);
  }, [attemptPlay, loadAndStartTrack]);

  const retryTrack = useCallback(() => {
    const track = currentTrackRef.current;
    if (!audioRef.current || !track) return;
    loadAndStartTrack(track, { forceReload: true });
  }, [loadAndStartTrack]);

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    playSeqRef.current += 1;
    audio.pause();
    setIsPlaying(false);
  }, []);

  const resume = useCallback(() => {
    const audio = audioRef.current;
    const track = currentTrackRef.current;
    if (!audio || !track) return;
    if (loadedSrcRef.current !== track.audioUrl || !audio.getAttribute('src')) {
      loadAndStartTrack(track, { forceReload: true });
      return;
    }
    const seq = ++playSeqRef.current;
    attemptPlay(audio, seq);
  }, [attemptPlay, loadAndStartTrack]);

  const seek = useCallback(
    (time: number) => {
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(time)) return;
      const dur = getFiniteDuration(audio, durationRef.current);
      const clamped = dur > 0 ? Math.min(Math.max(time, 0), dur) : Math.max(time, 0);
      audio.currentTime = clamped;
      setCurrentTime(clamped);
      persistProgress(currentTrackRef.current, clamped, dur, true);
    },
    [persistProgress]
  );

  const setRate = useCallback((rate: number) => {
    playbackRateRef.current = rate;
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, []);

  const setAudioVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    volumeRef.current = clamped;
    setVolume(clamped);
    if (clamped > 0 && isMutedRef.current) {
      isMutedRef.current = false;
      setIsMuted(false);
    }
    if (audioRef.current) {
      audioRef.current.volume = isMutedRef.current ? 0 : clamped;
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (isMutedRef.current) {
      isMutedRef.current = false;
      setIsMuted(false);
      if (audioRef.current) {
        audioRef.current.volume = volumeRef.current;
      }
    } else {
      isMutedRef.current = true;
      setIsMuted(true);
      if (audioRef.current) {
        audioRef.current.volume = 0;
      }
    }
  }, []);

  const closePlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio && currentTrackRef.current && !isClosingRef.current) {
      persistProgress(
        currentTrackRef.current,
        audio.currentTime,
        getFiniteDuration(audio, durationRef.current),
        true
      );
    }
    isClosingRef.current = true;
    playSeqRef.current += 1;
    loadedSrcRef.current = '';
    pendingSeekRef.current = null;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    currentTrackRef.current = null;
    queueRef.current = [];
    queueIndexRef.current = 0;
    durationRef.current = 0;
    setIsPlaying(false);
    setIsLoading(false);
    setCurrentTrack(null);
    setQueue([]);
    setQueueIndex(0);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(null);
  }, [persistProgress]);

  const hasNext = queue.length > 1 && queueIndex < queue.length - 1;
  const hasPrev = queue.length > 1 && queueIndex > 0;

  return (
    <AudioContext.Provider
      value={{
        currentTrack,
        lastPlayed,
        queue,
        queueIndex,
        hasNext,
        hasPrev,
        isPlaying,
        currentTime,
        duration,
        playbackRate,
        volume,
        isMuted,
        isLoading,
        audioError,
        playTrack,
        playQueue,
        resumeLastPlayed,
        clearLastPlayed,
        playNext,
        playPrev,
        togglePlay,
        pause,
        resume,
        seek,
        skip,
        setRate,
        setAudioVolume,
        toggleMute,
        closePlayer,
        retryTrack,
        clearError,
      }}
    >
      {children}
    </AudioContext.Provider>
  );
};

export const useAudio = () => {
  const context = useContext(AudioContext);
  if (!context) {
    throw new Error('useAudio must be used within an AudioProvider');
  }
  return context;
};
