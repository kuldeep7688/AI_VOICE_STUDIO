/**
 * Facts about the project shown on the Home screen and reused elsewhere,
 * kept in one place so the page and the checks can't drift apart.
 * Limits mirror backend/config.py; the durations were measured on 2026-12-16.
 */
import { LANGUAGES } from './languages';

export const REPO_URL = 'https://github.com/kuldeep7688/AI_VOICE_STUDIO';

export const MODELS = [
  {
    id: 'whisper-large-v3',
    vendor: 'OpenAI',
    job: 'Speech to text in all 5 languages, plus speech to English',
    usedBy: 'Transcribe, Translate',
    url: 'https://build.nvidia.com/openai/whisper-large-v3',
  },
  {
    id: 'riva-translate-1.6b',
    vendor: 'NVIDIA',
    job: 'Text translation between the 5 languages',
    usedBy: 'Translate',
    url: 'https://build.nvidia.com/nvidia/riva-translate-1_6b',
  },
  {
    id: 'magpie-tts-zeroshot',
    vendor: 'NVIDIA',
    job: 'Speaks any text in a voice cloned from a short sample',
    usedBy: 'Cloning, Re-voice',
    url: 'https://build.nvidia.com/nvidia/magpie-tts-zeroshot',
  },
  {
    id: 'bnr',
    vendor: 'NVIDIA',
    job: 'Background noise removal',
    usedBy: 'Clean',
    url: 'https://build.nvidia.com/nvidia/bnr',
  },
] as const;

export const LIMITS = {
  /** backend MAX_UPLOAD_SIZE_BYTES */
  uploadMB: 16,
  /** backend MAX_VOICE_SAMPLE_DURATION_SECS */
  voiceSampleSecs: 15,
  /** backend TTSCloneRequest.text max_length */
  ttsChars: 5000,
} as const;

export const LANGUAGE_NAMES = LANGUAGES.map(l => l.label).join(', ');

/** Per-language support as offered in the app; each language was tested live in every feature. */
export const LANGUAGE_SUPPORT = LANGUAGES.map(l => ({
  ...l,
  transcribe: true,
  translate: true,
  clone: true,
  sampleVoices: { en: 'female, male', fr: 'female', es: 'male', de: 'male', hi: '—' }[l.id] ?? '—',
}));

export const SAMPLE_VOICE_SOURCES = [
  { name: 'LibriTTS-R', authors: 'Koizumi et al., 2023', url: 'https://www.openslr.org/141/', voices: 'English (female, male)' },
  { name: 'Multilingual LibriSpeech', authors: 'Pratap et al., 2020', url: 'https://www.openslr.org/94/', voices: 'French, Spanish, German' },
] as const;

export const CC_BY_URL = 'https://creativecommons.org/licenses/by/4.0/';
export const NVIDIA_CATALOG_URL = 'https://build.nvidia.com';
