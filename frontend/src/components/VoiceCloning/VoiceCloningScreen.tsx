import { useState, useCallback, useEffect } from 'react';
import { ScreenHeader } from '../ScreenHeader';
import { GlassPanel } from '../ui/GlassPanel';
import { SectionLabel } from '../ui/SectionLabel';
import { Icon } from '../ui/Icon';
import { WaveformBars } from '../ui/WaveformBars';
import { VoiceSampleInput } from './VoiceSampleInput';
import type { Sample } from './VoiceSampleInput';
import { ClonedVoicePicker } from './ClonedVoicePicker';
import { TextInput } from './TextInput';
import { GenerateButton } from './GenerateButton';
import { AudioPlayer } from '../common/AudioPlayer';
import { ErrorBanner } from '../common/ErrorBanner';
import { useJobPolling } from '../../hooks/useJobPolling';
import { useVoices } from '../../hooks/useVoices';
import { useWaveformPeaks } from '../../hooks/useWaveformPeaks';
import { ttsClone } from '../../lib/api';
import { blobToWav } from '../../lib/blobUtils';
import { LANGUAGES } from '../../lib/languages';
import { createLogger } from '../../lib/logger';
import { LIMITS } from '../../lib/projectInfo';

const log = createLogger('voice-cloning');

/** Backend rejects longer samples (settings.max_voice_sample_duration_secs). */
const MAX_SAMPLE_SECS = LIMITS.voiceSampleSecs;

export function VoiceCloningScreen() {
  const [sample, setSample] = useState<Sample | null>(null);
  const [sampleUrl, setSampleUrl] = useState<string | null>(null);
  const [voiceName, setVoiceName] = useState('');
  const [selectedVoiceId, setSelectedVoiceId] = useState('');
  const [text, setText] = useState('');
  const [language, setLanguage] = useState('en');
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [dismissedJobId, setDismissedJobId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // One voice list for the whole screen, shared with the picker.
  const { voices, add } = useVoices();
  const { status, result, error: jobError } = useJobPolling(currentJobId);
  const isProcessing = status === 'processing' || status === 'queued';

  useEffect(() => {
    if (!sample) {
      setSampleUrl(null);
      return;
    }
    const url = URL.createObjectURL(sample.blob);
    setSampleUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [sample]);

  const shape = useWaveformPeaks(sampleUrl, 40);
  const sampleSecs = shape?.durationSecs ?? null;
  const tooLong = sampleSecs !== null && sampleSecs > MAX_SAMPLE_SECS;

  const handleGenerate = useCallback(async () => {
    if (!selectedVoiceId || !text.trim()) return;
    log.info(`Generate: voice=${selectedVoiceId} lang=${language} text_len=${text.trim().length}`);
    try {
      setError(null);
      const jobId = await ttsClone(selectedVoiceId, text.trim(), language);
      setCurrentJobId(jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate speech');
    }
  }, [selectedVoiceId, text, language]);

  const handleSaveVoice = useCallback(async () => {
    if (!sample || !voiceName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const wavBlob = await blobToWav(sample.blob);
      const voice = await add(voiceName.trim(), wavBlob);
      setSelectedVoiceId(voice.id);
      setVoiceName('');
      setSample(null);
    } catch (err) {
      setError(
        err instanceof DOMException && err.name === 'EncodingError'
          ? `Couldn't read "${sample.label}" as audio. Try a WAV, MP3, M4A or WebM file.`
          : `Couldn't save voice: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    setSaving(false);
  }, [sample, voiceName, add]);

  const visibleJobError = currentJobId !== dismissedJobId ? jobError : null;

  return (
    <>
      <ScreenHeader title="Voice Cloning" modelPill="magpie-tts-zeroshot" />
      <ErrorBanner
        message={error || visibleJobError}
        onDismiss={() => {
          setError(null);
          setDismissedJobId(currentJobId);
        }}
      />

      <div className="grid grid-cols-12 gap-6">
        {/* Create New Voice — 7 cols */}
        <div className="col-span-12 lg:col-span-7 space-y-4">
          <div className="flex items-center gap-3">
            <Icon name="settings_voice" size={22} className="text-primary" />
            <h3 className="text-[18px] font-bold text-on-surface">Create New Voice</h3>
          </div>

          <VoiceSampleInput
            sample={sample}
            onSampleChange={setSample}
            voiceName={voiceName}
            onVoiceNameChange={setVoiceName}
            onSave={handleSaveVoice}
            isSaving={saving}
            saveBlockedReason={tooLong ? `Sample is longer than ${MAX_SAMPLE_SECS}s` : null}
          />
        </div>

        {/* Sample preview — 5 cols */}
        <div className="col-span-12 lg:col-span-5 space-y-4">
          <SectionLabel>Sample</SectionLabel>

          <GlassPanel className="p-4 space-y-3">
            {sample && sampleUrl ? (
              <>
                <WaveformBars bars={shape?.peaks ?? []} color="var(--primary)" height={64} />
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-on-surface-variant truncate">{sample.label}</span>
                  <span className={tooLong ? 'text-error' : 'text-on-surface'}>
                    {sampleSecs !== null ? `${sampleSecs.toFixed(1)}s` : '…'}
                  </span>
                </div>
                {tooLong && (
                  <p role="alert" className="text-[12px] text-error">
                    Too long: samples must be {MAX_SAMPLE_SECS}s or shorter. Trim it or record again.
                  </p>
                )}
                <AudioPlayer audioUrl={sampleUrl} />
              </>
            ) : (
              <p className="py-6 text-center text-[12px] text-on-surface-variant font-mono">
                Upload or record a sample to preview it here
              </p>
            )}
          </GlassPanel>

          {/* Pro Workshop Tips */}
          <GlassPanel className="p-4">
            <SectionLabel>Pro Workshop Tips</SectionLabel>
            <ul className="mt-3 space-y-2">
              {[
                'Record in a quiet environment for best results',
                'Keep samples between 5 and 15 seconds',
                'Use varied intonation for richer cloning',
                'Avoid background music or echo',
              ].map((tip, i) => (
                <li key={i} className="flex items-start gap-2 text-[13px] text-on-surface-variant">
                  <Icon name="check_circle" size={16} className="text-primary shrink-0 mt-0.5" />
                  {tip}
                </li>
              ))}
            </ul>
          </GlassPanel>
        </div>

        {/* Test Voice Output — 12 cols */}
        <div className="col-span-12 space-y-4">
          <SectionLabel>Test Voice Output</SectionLabel>
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-12 lg:col-span-7 space-y-4">
              <TextInput value={text} onChange={setText} />
              <label className="flex items-center gap-3 text-[12px] text-on-surface-variant">
                <span className="font-mono uppercase tracking-wider text-[10px]">Text language</span>
                <select
                  value={language}
                  onChange={e => setLanguage(e.target.value)}
                  className="px-3 py-1.5 bg-surface-container-lowest border border-outline/30 rounded-lg text-[12px] text-on-surface outline-none focus:border-primary/40"
                >
                  {LANGUAGES.map(l => (
                    <option key={l.id} value={l.id}>{l.label}</option>
                  ))}
                </select>
              </label>
              <ClonedVoicePicker voices={voices} selectedId={selectedVoiceId} onSelect={setSelectedVoiceId} />
              <GenerateButton
                disabled={!selectedVoiceId || !text.trim()}
                isLoading={isProcessing}
                onClick={handleGenerate}
              />
            </div>
            <div className="col-span-12 lg:col-span-5 space-y-4">
              <AudioPlayer
                audioUrl={result?.audio_url || null}
                downloadName="cloned-voice.wav"
                exportLabel="Export Test Clip"
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
