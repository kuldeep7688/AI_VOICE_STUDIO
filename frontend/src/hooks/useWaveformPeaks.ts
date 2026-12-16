import { useEffect, useState } from 'react';
import { createLogger } from '../lib/logger';

const log = createLogger('waveform');

export interface AudioShape {
  peaks: number[];
  durationSecs: number;
}

const cache = new Map<string, AudioShape>();

/** Downsample decoded audio to `bars` peak values in 0–1. */
export function computePeaks(samples: Float32Array, bars: number): number[] {
  if (samples.length === 0 || bars <= 0) return [];
  const size = Math.max(1, Math.floor(samples.length / bars));
  const peaks: number[] = [];
  for (let b = 0; b < bars; b++) {
    let max = 0;
    const end = Math.min(samples.length, (b + 1) * size);
    for (let i = b * size; i < end; i++) {
      const v = Math.abs(samples[i]);
      if (v > max) max = v;
    }
    peaks.push(max);
  }
  const top = Math.max(...peaks) || 1;
  // Normalise, with a floor so silent stretches still show a hairline.
  return peaks.map(p => Math.max(0.06, p / top));
}

/**
 * Real waveform peaks + duration for an audio URL (http or blob:), or null
 * while loading / when decoding isn't possible (e.g. in tests).
 */
export function useWaveformPeaks(url: string | null, bars = 32): AudioShape | null {
  const key = url ? `${url}#${bars}` : null;
  const [peaks, setPeaks] = useState<AudioShape | null>(key ? cache.get(key) ?? null : null);

  useEffect(() => {
    if (!url || !key) {
      setPeaks(null);
      return;
    }
    const cached = cache.get(key);
    if (cached) {
      setPeaks(cached);
      return;
    }
    setPeaks(null);
    if (typeof OfflineAudioContext === 'undefined') return;
    let cancelled = false;
    (async () => {
      try {
        const data = await (await fetch(url)).arrayBuffer();
        const ctx = new OfflineAudioContext(1, 1, 44100);
        const buf = await ctx.decodeAudioData(data);
        const result = { peaks: computePeaks(buf.getChannelData(0), bars), durationSecs: buf.duration };
        cache.set(key, result);
        if (!cancelled) setPeaks(result);
      } catch (err) {
        log.warn(`Waveform decode failed for ${url.slice(0, 60)}`, err);
      }
    })();
    return () => { cancelled = true; };
  }, [url, key, bars]);

  return peaks;
}
