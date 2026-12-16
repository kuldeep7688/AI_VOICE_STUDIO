import { useState, useRef, useCallback, useEffect } from 'react';
import { createLogger } from '../lib/logger';

const log = createLogger('audio-player');

interface AudioPlayerState {
  isPlaying: boolean;
  duration: number;
  currentTime: number;
  volume: number;
}

interface Options {
  /** Start playing as soon as the clip loads. */
  autoPlay?: boolean;
}

export function useAudioPlayer(url: string | null, { autoPlay = false }: Options = {}) {
  const [state, setState] = useState<AudioPlayerState>({
    isPlaying: false,
    duration: 0,
    currentTime: 0,
    volume: 1,
  });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const volumeRef = useRef(1);

  useEffect(() => {
    // A new clip starts from a clean slate (otherwise "playing" and the old
    // duration carry over from the previous clip).
    setState(prev => ({ ...prev, isPlaying: false, duration: 0, currentTime: 0 }));
    if (!url) {
      audioRef.current = null;
      return;
    }
    const audio = new Audio(url);
    audio.volume = volumeRef.current;
    audioRef.current = audio;
    let unmounted = false;

    audio.onloadedmetadata = () => {
      if (unmounted) return;
      setState(prev => ({ ...prev, duration: Number.isFinite(audio.duration) ? audio.duration : 0 }));
    };
    audio.ontimeupdate = () => {
      if (unmounted) return;
      setState(prev => ({ ...prev, currentTime: audio.currentTime }));
    };
    audio.onplay = () => { if (!unmounted) setState(prev => ({ ...prev, isPlaying: true })); };
    audio.onpause = () => { if (!unmounted) setState(prev => ({ ...prev, isPlaying: false })); };
    audio.onended = () => {
      if (unmounted) return;
      setState(prev => ({ ...prev, isPlaying: false, currentTime: 0 }));
    };
    audio.onerror = () => {
      if (unmounted) return;
      log.error(`Audio error: code=${audio.error?.code} url=${url.slice(0, 50)}...`);
    };
    if (autoPlay) {
      audio.play().catch(err => {
        // AbortError = the user switched/closed before playback started: normal.
        if (err?.name !== 'AbortError') log.warn('Autoplay blocked', err);
      });
    }

    return () => {
      unmounted = true;
      audio.pause();
      audio.src = '';
    };
  }, [url, autoPlay]);

  const play = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    log.info(`Play: url=${url?.slice(0, 50)}...`);
    audio.play().catch(err => log.error('Play failed', err));
  }, [url]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(time)) return;
    const max = Number.isFinite(audio.duration) ? audio.duration : time;
    audio.currentTime = Math.min(Math.max(0, time), max);
    setState(prev => ({ ...prev, currentTime: audio.currentTime }));
  }, []);

  const skip = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (audio) seek(audio.currentTime + seconds);
  }, [seek]);

  const setVolume = useCallback((vol: number) => {
    volumeRef.current = vol;
    if (audioRef.current) audioRef.current.volume = vol;
    setState(prev => ({ ...prev, volume: vol }));
  }, []);

  return { ...state, play, pause, seek, skip, setVolume };
}
