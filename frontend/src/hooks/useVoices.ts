import { useState, useEffect, useCallback } from 'react';
import { getVoices, saveVoice, deleteVoice, renameVoice } from '../lib/api';
import type { Voice } from '../lib/api';
import { createLogger } from '../lib/logger';

const log = createLogger('voices');

export type { Voice };

/**
 * Voice library state. Each call owns its own list, so a screen that both
 * adds voices and shows a picker must call this ONCE and pass `voices` down —
 * a second instance won't see the new voice until it refetches.
 */
export function useVoices() {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [loading, setLoading] = useState(false);

  const fetch = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getVoices();
      setVoices(data);
    } catch (err) {
      log.error('Failed to fetch voices', err);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  /** Saves a voice; throws with the server's message on failure. */
  const add = useCallback(async (name: string, audio: Blob): Promise<Voice> => {
    log.info('Add voice: name=%s size=%d', name, audio.size);
    const voice = await saveVoice(name, audio);
    // newest of the user's voices, after the built-in samples (same order as the API)
    setVoices(prev => [...prev.filter(v => v.builtin), voice, ...prev.filter(v => !v.builtin)]);
    return voice;
  }, []);

  /** Renames a voice; throws with the server's message on failure. */
  const rename = useCallback(async (id: string, name: string): Promise<void> => {
    log.info('Rename voice: id=%s', id);
    const updated = await renameVoice(id, name);
    setVoices(prev => prev.map(v => (v.id === id ? updated : v)));
  }, []);

  const remove = useCallback(async (id: string) => {
    try {
      log.info('Delete voice: id=%s', id);
      await deleteVoice(id);
      setVoices(prev => prev.filter(v => v.id !== id));
    } catch (err) {
      log.error('Delete voice failed', err);
    }
  }, []);

  return { voices, loading, add, remove, rename, refresh: fetch };
}
