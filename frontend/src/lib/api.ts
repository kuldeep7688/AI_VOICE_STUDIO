import { createLogger } from './logger';

const log = createLogger('api');
// Relative: the backend serves this app in production (./start.sh); in development
// the Vite proxy forwards /api, /audio and /docs to the backend.
const BASE = '/api';

interface JobResult {
  audio_url?: string;
  text?: string;
  translated_text?: string;
}

interface JobResponse {
  job_id: string;
  status: 'queued' | 'processing' | 'done' | 'failed';
  progress: number;
  step: string | null;
  steps_completed: number;
  total_steps: number;
  result: JobResult | null;
  error: { stage: string | null; message: string } | null;
  created_at: string;
}

export interface Voice {
  id: string;
  name: string;
  filename: string;
  duration_secs: number;
  created_at: string;
  /** Where to play the sample from (/audio/voices/… or /audio/samples/…). */
  audio_url: string;
  /** Built-in sample voice: read-only, shown first. */
  builtin: boolean;
  /** License credit for built-in samples. */
  attribution?: string | null;
}

interface Clip {
  id: string;
  name: string;
  filename: string;
  duration_secs: number;
  created_at: string;
  source_job_id: string;
}

/** Turn a FastAPI error body ({detail: string | [{msg}]}) into one readable line. */
export function errorMessageFromBody(status: number, text: string): string {
  try {
    const body = JSON.parse(text) as { detail?: unknown };
    if (typeof body.detail === 'string') return body.detail;
    if (Array.isArray(body.detail)) {
      return body.detail
        .map(d => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: unknown }).msg) : String(d)))
        .join('; ');
    }
  } catch {
    // not JSON — fall through
  }
  return text.trim() ? `Server error ${status}: ${text.slice(0, 200)}` : `Server error ${status}`;
}

async function handleResponse<T>(resp: Response): Promise<T> {
  if (!resp.ok) {
    const text = await resp.text();
    log.error(`${resp.url} -> ${resp.status}: ${text.slice(0, 200)}`);
    throw new Error(errorMessageFromBody(resp.status, text));
  }
  if (resp.status === 204) return undefined as T;
  return resp.json();
}

async function apiCall<T>(
  url: string,
  options: RequestInit,
  bodySize?: number,
): Promise<T> {
  const method = options.method || 'GET';
  log.info(`${method} ${url}${bodySize ? ` (${bodySize}b)` : ''}`);
  const start = performance.now();
  try {
    const resp = await fetch(url, options);
    const elapsed = ((performance.now() - start) / 1000).toFixed(2);
    log.debug(`${method} ${url} -> ${resp.status} (${elapsed}s)`);
    return handleResponse<T>(resp);
  } catch (err) {
    const elapsed = ((performance.now() - start) / 1000).toFixed(2);
    log.error(`${method} ${url} failed after ${elapsed}s:`, err);
    throw err;
  }
}

export async function ttsClone(voiceId: string, text: string, language = 'en'): Promise<string> {
  const resp = await apiCall<{ job_id: string }>(`${BASE}/tts/clone`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ voice_id: voiceId, text, language }),
  }, text.length);
  return resp.job_id;
}

export async function runPipeline(
  audio: Blob,
  steps: string[],
  targetLanguage?: string,
  voiceId?: string
): Promise<string> {
  const form = new FormData();
  form.append('audio', audio, 'recording.wav');
  form.append('steps', steps.join(','));
  if (targetLanguage) form.append('target_language', targetLanguage);
  if (voiceId) form.append('voice_id', voiceId);
  const resp = await apiCall<{ job_id: string }>(`${BASE}/studio/pipeline`, { method: 'POST', body: form }, audio.size);
  return resp.job_id;
}

export async function getJob(jobId: string): Promise<JobResponse> {
  return apiCall<JobResponse>(`${BASE}/jobs/${jobId}`, { method: 'GET' });
}

export async function saveVoice(name: string, audio: Blob): Promise<Voice> {
  const form = new FormData();
  form.append('name', name);
  form.append('audio', audio, 'voice.wav');
  return apiCall<Voice>(`${BASE}/voices`, { method: 'POST', body: form }, audio.size);
}

export async function getVoices(): Promise<Voice[]> {
  const data = await apiCall<{ voices: Voice[] }>(`${BASE}/voices`, { method: 'GET' });
  return data.voices;
}

export async function renameVoice(voiceId: string, name: string): Promise<Voice> {
  return apiCall<Voice>(`${BASE}/voices/${voiceId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

export async function deleteVoice(voiceId: string): Promise<void> {
  await apiCall<void>(`${BASE}/voices/${voiceId}`, { method: 'DELETE' });
}

export async function getClips(): Promise<Clip[]> {
  const data = await apiCall<{ clips: Clip[] }>(`${BASE}/clips`, { method: 'GET' });
  return data.clips;
}

export async function deleteClip(clipId: string): Promise<void> {
  await apiCall<void>(`${BASE}/clips/${clipId}`, { method: 'DELETE' });
}

export const API_DOCS_URL = '/docs';

export async function checkHealth(): Promise<boolean> {
  try {
    const resp = await fetch(`${BASE}/health`, { method: 'GET' });
    return resp.ok;
  } catch {
    return false;
  }
}
