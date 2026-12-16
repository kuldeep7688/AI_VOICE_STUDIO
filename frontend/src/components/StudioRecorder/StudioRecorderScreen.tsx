import { useState, useCallback, useEffect, useRef } from 'react';
import { ScreenHeader } from '../ScreenHeader';
import { GlassPanel } from '../ui/GlassPanel';
import { SectionLabel } from '../ui/SectionLabel';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Knob } from '../ui/Knob';
import { WaveformBars } from '../ui/WaveformBars';
import { WaveformViz } from './WaveformViz';
import { StageOutput } from './StageOutput';
import { AudioPlayer } from '../common/AudioPlayer';
import { ErrorBanner } from '../common/ErrorBanner';
import { useJobPolling } from '../../hooks/useJobPolling';
import { useRecorder } from '../../hooks/useRecorder';
import { useVoices } from '../../hooks/useVoices';
import { useWaveformPeaks } from '../../hooks/useWaveformPeaks';
import { runPipeline } from '../../lib/api';
import { blobToWav, knobToCompRatio, knobToGainDb } from '../../lib/blobUtils';
import { LANGUAGES } from '../../lib/languages';
import { createLogger } from '../../lib/logger';

const log = createLogger('studio-recorder');

/** Pipeline order. Steps always run in this order, whatever order they were ticked in. */
export const STAGES = [
  { id: 'clean', label: 'Clean', desc: 'BNR' },
  { id: 'transcribe', label: 'Transcribe', desc: 'Whisper' },
  { id: 'translate', label: 'Translate', desc: 'Riva Translate' },
  { id: 'revoice', label: 'Re-voice', desc: 'Magpie zero-shot' },
] as const;

export function orderSteps(steps: string[]): string[] {
  return STAGES.map(s => s.id).filter(id => steps.includes(id));
}

const GAIN_DEFAULT = 50; // 0 dB
const COMP_DEFAULT = 0; // 1:1 (off)

interface Take {
  blob: Blob;
  label: string;
}

function formatClock(secs: number) {
  return `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;
}

export function StudioRecorderScreen() {
  const [take, setTake] = useState<Take | null>(null);
  const [takeUrl, setTakeUrl] = useState<string | null>(null);
  const [steps, setSteps] = useState<string[]>(['clean', 'transcribe']);
  const [targetLanguage, setTargetLanguage] = useState('fr');
  const [selectedVoiceId, setSelectedVoiceId] = useState('');
  const [gain, setGain] = useState(GAIN_DEFAULT);
  const [comp, setComp] = useState(COMP_DEFAULT);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [dismissedJobId, setDismissedJobId] = useState<string | null>(null);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { voices } = useVoices();
  const recorder = useRecorder();
  const { isRecording, isPaused, duration, audioBlob, stream } = recorder;
  const { status, result, step, steps_completed, total_steps, error: jobError } = useJobPolling(currentJobId);
  const isProcessing = starting || status === 'processing' || status === 'queued';

  // Every finished take replaces the previous one.
  useEffect(() => {
    if (audioBlob) setTake({ blob: audioBlob, label: 'Recording' });
  }, [audioBlob]);

  useEffect(() => {
    if (!take) {
      setTakeUrl(null);
      return;
    }
    const url = URL.createObjectURL(take.blob);
    setTakeUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [take]);

  const shape = useWaveformPeaks(takeUrl, 96);

  const gainDb = knobToGainDb(gain);
  const compRatio = knobToCompRatio(comp);
  const orderedSteps = orderSteps(steps);
  const needsVoice = steps.includes('revoice') && !selectedVoiceId;
  const runBlockedReason = !take
    ? 'Record or upload audio first'
    : orderedSteps.length === 0
      ? 'Pick at least one step'
      : needsVoice
        ? 'Pick a voice for Re-voice'
        : null;

  const handleRun = useCallback(async () => {
    if (!take || runBlockedReason) return;
    log.info(`Run pipeline: steps=${orderedSteps.join(',')} lang=${targetLanguage} voice=${selectedVoiceId} gain=${gainDb}dB comp=${compRatio}:1`);
    setStarting(true);
    try {
      setScreenError(null);
      const wavBlob = await blobToWav(take.blob, { gainDb, compRatio });
      const jobId = await runPipeline(
        wavBlob,
        orderedSteps,
        targetLanguage,
        steps.includes('revoice') ? selectedVoiceId : undefined,
      );
      setCurrentJobId(jobId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setScreenError(
        err instanceof DOMException && err.name === 'EncodingError'
          ? `Couldn't read "${take.label}" as audio. Try a WAV, MP3, M4A or WebM file.`
          : `Couldn't start the pipeline: ${msg}`,
      );
    }
    setStarting(false);
  }, [take, runBlockedReason, orderedSteps, steps, targetLanguage, selectedVoiceId, gainDb, compRatio]);

  const toggleStep = (stepId: string) => {
    setSteps(prev =>
      prev.includes(stepId) ? prev.filter(s => s !== stepId) : [...prev, stepId]
    );
  };

  const visibleJobError = currentJobId !== dismissedJobId ? jobError : null;
  const stepLabel = STAGES.find(s => s.id === step)?.label ?? step ?? '';

  return (
    <>
      <ScreenHeader title="Studio Recorder" modelPill="whisper · riva-translate · magpie · BNR" />
      <ErrorBanner
        message={screenError || (visibleJobError ? `${stepLabel ? `${stepLabel} failed: ` : ''}${visibleJobError}` : null)}
        onDismiss={() => {
          setScreenError(null);
          setDismissedJobId(currentJobId);
        }}
      />

      <div className="flex gap-6 min-h-[calc(100vh-220px)]">
        {/* Main Canvas */}
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          {/* Studio Toolbar */}
          <div className="h-12 flex items-center justify-between px-4 bg-surface-container rounded-xl">
            <div className="flex items-center gap-4 min-w-0">
              <span className="text-[13px] font-medium text-on-surface">Take</span>
              <span className="text-[11px] font-mono text-on-surface-variant truncate">
                {isRecording
                  ? isPaused ? 'paused' : 'recording…'
                  : take
                    ? `${take.label}${shape ? ` · ${shape.durationSecs.toFixed(1)}s` : ''}`
                    : 'no audio yet'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isRecording && (
                <span className="flex items-center gap-1.5 text-error font-mono text-[12px] tabular-nums" aria-live="polite">
                  <span className={`w-2 h-2 rounded-full bg-error ${isPaused ? '' : 'animate-pulse'}`} />
                  {formatClock(duration)}
                </span>
              )}
              {!isRecording && (
                <>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-press flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                  >
                    <Icon name="upload_file" size={16} />
                    Upload
                  </button>
                  {take && (
                    <button
                      onClick={() => { setTake(null); recorder.clear(); }}
                      className="btn-press flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] text-on-surface-variant hover:text-error hover:bg-error/10"
                    >
                      <Icon name="delete" size={16} />
                      Discard
                    </button>
                  )}
                </>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                data-testid="take-file-input"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) setTake({ blob: file, label: file.name });
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Waveform Viewport */}
          <div className="flex-1 min-h-48 relative bg-surface-container rounded-xl border border-outline/20 overflow-hidden">
            <div className="absolute inset-0 opacity-[0.04]"
              style={{
                backgroundImage: 'linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)',
                backgroundSize: '40px 40px',
              }}
            />
            <WaveformViz isRecording={isRecording && !isPaused} stream={stream} />
            {!isRecording && take && (
              <div className="absolute inset-0 flex flex-col justify-center gap-4 p-6">
                <WaveformBars bars={shape?.peaks ?? []} color="var(--primary)" height={120} />
                <AudioPlayer audioUrl={takeUrl} downloadName="take.wav" exportLabel="Export take" />
              </div>
            )}
            {!isRecording && !take && (
              <div className="absolute inset-0 flex items-center justify-center text-on-surface-variant font-mono text-[12px]">
                Record or upload audio to begin
              </div>
            )}
            {isRecording && isPaused && (
              <div className="absolute inset-0 flex items-center justify-center text-on-surface-variant font-mono text-[12px]">
                Paused, press Resume to continue
              </div>
            )}
          </div>

          {/* Transport Controls */}
          <GlassPanel className="flex items-center justify-center gap-6 py-4">
            <button
              onClick={recorder.stop}
              disabled={!isRecording}
              className="btn-press flex flex-col items-center gap-1 text-on-surface-variant hover:text-on-surface transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Icon name="stop" size={24} />
              <span className="text-[10px] font-mono">Stop</span>
            </button>
            <button
              onClick={isRecording ? recorder.stop : recorder.start}
              aria-label={isRecording ? 'Stop recording' : take ? 'Record a new take' : 'Start recording'}
              className={`btn-press w-20 h-20 rounded-full flex items-center justify-center border-4 transition-all ${
                isRecording
                  ? 'border-error bg-error/10 text-error shadow-[0_0_20px_color-mix(in_srgb,var(--error)_30%,transparent)]'
                  : 'border-error/60 hover:border-error text-error'
              }`}
            >
              <Icon name={isRecording ? 'stop' : 'mic'} size={36} />
            </button>
            <button
              onClick={isPaused ? recorder.resume : recorder.pause}
              disabled={!isRecording}
              className="btn-press flex flex-col items-center gap-1 text-on-surface-variant hover:text-on-surface transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Icon name={isPaused ? 'play_arrow' : 'pause'} size={24} />
              <span className="text-[10px] font-mono">{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          </GlassPanel>
          {recorder.error && <p role="alert" className="text-error text-xs text-center">{recorder.error}</p>}

          {/* Transcript */}
          <GlassPanel className="p-4 max-h-40 overflow-y-auto">
            <SectionLabel>Transcript</SectionLabel>
            <p className="mt-2 text-[13px] text-on-surface-variant font-mono">
              {result?.text
                ? result.text
                : isRecording
                  ? 'Recording… the transcript appears after you run Transcribe.'
                  : 'Run the pipeline with Transcribe to see the transcript here.'}
            </p>
          </GlassPanel>
        </div>

        {/* Right Pipeline Sidebar */}
        <div className="w-80 shrink-0 flex flex-col gap-4">
          <div className="space-y-3">
            <SectionLabel>Processing Pipeline</SectionLabel>

            {STAGES.map(s => (
              <div key={s.id}>
                <label className="flex items-center gap-3 py-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={steps.includes(s.id)}
                    onChange={() => toggleStep(s.id)}
                    className="peer sr-only"
                  />
                  <span className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50 ${
                    steps.includes(s.id)
                      ? 'bg-primary border-primary text-on-primary'
                      : 'border-outline/50 group-hover:border-outline'
                  }`}>
                    {steps.includes(s.id) && <Icon name="check" size={12} filled />}
                  </span>
                  <div className="flex-1">
                    <span className="text-[13px] text-on-surface">{s.label}</span>{' '}
                    <span className="ml-1 text-[10px] font-mono text-on-surface-variant">{s.desc}</span>
                  </div>
                </label>
                {s.id === 'translate' && steps.includes('translate') && (
                  <select
                    aria-label="Target language"
                    value={targetLanguage}
                    onChange={e => setTargetLanguage(e.target.value)}
                    className="ml-7 mt-1 w-[calc(100%-28px)] px-3 py-1.5 bg-surface-container-lowest border border-outline/30 rounded-lg text-[12px] text-on-surface outline-none focus:border-primary/40"
                  >
                    {LANGUAGES.map(l => (
                      <option key={l.id} value={l.id}>Into {l.label}</option>
                    ))}
                  </select>
                )}
                {s.id === 'revoice' && steps.includes('revoice') && (
                  <select
                    aria-label="Re-voice with"
                    value={selectedVoiceId}
                    onChange={e => setSelectedVoiceId(e.target.value)}
                    className={`ml-7 mt-1 w-[calc(100%-28px)] px-3 py-1.5 bg-surface-container-lowest border rounded-lg text-[12px] text-on-surface outline-none focus:border-primary/40 ${
                      needsVoice ? 'border-error/60' : 'border-outline/30'
                    }`}
                  >
                    <option value="">Select voice...</option>
                    {[
                      { label: 'Sample voices', list: voices.filter(v => v.builtin) },
                      { label: 'Your voices', list: voices.filter(v => !v.builtin) },
                    ].map(g => g.list.length > 0 && (
                      <optgroup key={g.label} label={g.label}>
                        {g.list.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                      </optgroup>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>

          {/* Input processing */}
          <div className="pt-3 border-t border-outline/20">
            <SectionLabel>Input Processing</SectionLabel>
            <div className="flex justify-center gap-8 mt-3">
              <Knob
                value={gain}
                onChange={setGain}
                defaultValue={GAIN_DEFAULT}
                label="Gain"
                display={`${gainDb > 0 ? '+' : ''}${gainDb}dB`}
              />
              <Knob
                value={comp}
                onChange={setComp}
                defaultValue={COMP_DEFAULT}
                label="Comp"
                display={compRatio <= 1 ? 'off' : `${compRatio}:1`}
              />
            </div>
            <p className="mt-2 text-center text-[10px] font-mono text-on-surface-variant">
              Applied to the take when you run the pipeline · drag, scroll or use arrow keys · double-click to reset
            </p>
          </div>

          {/* Run Pipeline */}
          <Button
            variant="primary-container"
            fullWidth
            disabled={!!runBlockedReason || isProcessing}
            title={runBlockedReason ?? undefined}
            onClick={handleRun}
            className="py-3"
          >
            <Icon name="bolt" size={18} />
            <span className="font-mono text-[12px] tracking-[0.1em] uppercase">
              {!isProcessing
                ? 'Run Pipeline'
                : !starting && stepLabel
                  ? `Running ${stepLabel} (${steps_completed}/${total_steps})`
                  : 'Starting…'}
            </span>
          </Button>
          {runBlockedReason && !isProcessing && (
            <p className="-mt-2 text-center text-[11px] text-on-surface-variant">{runBlockedReason}</p>
          )}

          <StageOutput
            result={result}
            failed={status === 'failed'}
            completedSteps={steps_completed}
            totalSteps={total_steps}
          />
        </div>
      </div>
    </>
  );
}
