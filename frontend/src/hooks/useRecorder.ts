import { useState, useRef, useCallback, useEffect } from 'react';
import { createLogger } from '../lib/logger';

const log = createLogger('recorder');

interface RecorderState {
  isRecording: boolean;
  isPaused: boolean;
  /** Elapsed recording time in whole seconds (pauses excluded). */
  duration: number;
  /** The latest finished take. Starting a new take clears it. */
  audioBlob: Blob | null;
  error: string | null;
  stream: MediaStream | null;
}

const INITIAL: RecorderState = {
  isRecording: false,
  isPaused: false,
  duration: 0,
  audioBlob: null,
  error: null,
  stream: null,
};

export function useRecorder() {
  const [state, setState] = useState<RecorderState>(INITIAL);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Elapsed time is accumulated across pause/resume segments.
  const segmentStartRef = useRef<number>(0);
  const elapsedBeforeRef = useRef<number>(0);

  const clearTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const startTimer = () => {
    clearTimer();
    segmentStartRef.current = Date.now();
    timerRef.current = setInterval(() => {
      const ms = elapsedBeforeRef.current + (Date.now() - segmentStartRef.current);
      setState(prev => ({ ...prev, duration: Math.floor(ms / 1000) }));
    }, 250);
  };

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const recorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus',
        audioBitsPerSecond: 128000,
      });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const ms = elapsedBeforeRef.current;
        log.info(`Recording stopped: duration=${(ms / 1000).toFixed(1)}s size=${blob.size}b`);
        setState(prev => ({
          ...prev,
          isRecording: false,
          isPaused: false,
          audioBlob: blob,
          duration: Math.round(ms / 1000),
          stream: null,
        }));
        stream.getTracks().forEach(t => t.stop());
      };

      recorder.start();
      elapsedBeforeRef.current = 0;
      startTimer();

      log.info('Recording started');
      setState({ ...INITIAL, isRecording: true, stream });
    } catch (err) {
      const message = err instanceof DOMException && err.name === 'NotAllowedError'
        ? 'Microphone access denied — allow it in the browser address bar'
        : err instanceof DOMException && err.name === 'NotFoundError'
          ? 'No microphone found'
          : `Recording error: ${err instanceof Error ? err.message : String(err)}`;
      log.error(message, err);
      setState(prev => ({ ...prev, error: message }));
    }
  }, []);

  const stop = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      if (rec.state === 'recording') {
        elapsedBeforeRef.current += Date.now() - segmentStartRef.current;
      }
      rec.stop();
    }
    clearTimer();
  }, []);

  const pause = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'recording') {
      rec.pause();
      elapsedBeforeRef.current += Date.now() - segmentStartRef.current;
      clearTimer();
      setState(prev => ({ ...prev, isPaused: true }));
    }
  }, []);

  const resume = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'paused') {
      rec.resume();
      startTimer();
      setState(prev => ({ ...prev, isPaused: false }));
    }
  }, []);

  /** Discard the current take. */
  const clear = useCallback(() => {
    setState(prev => ({ ...prev, audioBlob: null, duration: 0 }));
  }, []);

  useEffect(() => () => {
    clearTimer();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
  }, []);

  return { ...state, start, stop, pause, resume, clear };
}
