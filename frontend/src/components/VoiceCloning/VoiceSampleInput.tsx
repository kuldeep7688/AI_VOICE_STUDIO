import { useEffect, useRef, useState } from 'react';
import { useRecorder } from '../../hooks/useRecorder';
import { GlassPanel } from '../ui/GlassPanel';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';

export interface Sample {
  blob: Blob;
  /** "Recording" or the uploaded file's name. */
  label: string;
}

interface Props {
  sample: Sample | null;
  onSampleChange: (sample: Sample | null) => void;
  voiceName: string;
  onVoiceNameChange: (name: string) => void;
  onSave: () => void;
  isSaving: boolean;
  /** When set, Save is disabled and this explains why. */
  saveBlockedReason?: string | null;
}

function formatClock(secs: number) {
  return `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
}

export function VoiceSampleInput({
  sample, onSampleChange, voiceName, onVoiceNameChange, onSave, isSaving, saveBlockedReason,
}: Props) {
  const { isRecording, duration, audioBlob, error, start, stop } = useRecorder();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  // Every finished take becomes the sample (a second take replaces the first).
  useEffect(() => {
    if (audioBlob) onSampleChange({ blob: audioBlob, label: 'Recording' });
  }, [audioBlob, onSampleChange]);

  const acceptFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(wav|mp3|m4a|ogg|webm|flac)$/i.test(file.name)) {
      setFileError(`"${file.name}" is not an audio file`);
      return;
    }
    setFileError(null);
    onSampleChange({ blob: file, label: file.name });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        {/* Upload Card */}
        <GlassPanel
          role="button"
          tabIndex={0}
          aria-label="Upload a voice sample"
          className={`p-6 flex flex-col items-center justify-center gap-3 min-h-[160px] cursor-pointer transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
            dragOver ? 'border-primary bg-primary/10' : 'hover:border-primary/30'
          }`}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current?.click(); }
          }}
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={e => {
            e.preventDefault();
            setDragOver(false);
            acceptFile(e.dataTransfer.files?.[0]);
          }}
        >
          <Icon name="cloud_upload" size={32} className={dragOver ? 'text-primary' : 'text-on-surface-variant'} />
          <p className="text-[13px] font-medium text-on-surface">Upload Audio</p>
          <p className="text-[11px] text-on-surface-variant font-mono text-center">
            DRAG & DROP
            <br />or click to browse
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={e => {
              acceptFile(e.target.files?.[0]);
              e.target.value = ''; // allow re-selecting the same file
            }}
            className="hidden"
            data-testid="sample-file-input"
          />
        </GlassPanel>

        {/* Record Card */}
        <GlassPanel className="p-6 flex flex-col items-center justify-center gap-3 min-h-[160px]">
          <div className="text-[28px] font-mono text-on-surface font-bold tabular-nums" aria-live="polite">
            {formatClock(isRecording ? duration : 0)}
          </div>
          <button
            onClick={isRecording ? stop : start}
            aria-label={isRecording ? 'Stop recording' : 'Record a sample'}
            className={`btn-press w-12 h-12 rounded-full flex items-center justify-center border-2 transition-all ${
              isRecording
                ? 'border-error bg-error/10 text-error'
                : 'border-primary text-primary hover:bg-primary/10'
            }`}
          >
            <Icon name={isRecording ? 'stop' : 'mic'} size={22} />
          </button>
          <p className="text-[11px] text-on-surface-variant font-mono">
            {isRecording ? 'Recording… click to stop' : 'Record Sample'}
          </p>
        </GlassPanel>
      </div>

      {/* Which sample is loaded */}
      {sample && (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-primary/10 border border-primary/25 text-[12px]">
          <span className="flex items-center gap-2 min-w-0 text-on-surface">
            <Icon name="check_circle" size={16} className="text-primary shrink-0" />
            <span className="truncate">Sample ready: <strong>{sample.label}</strong></span>
          </span>
          <button
            onClick={() => onSampleChange(null)}
            className="btn-press text-on-surface-variant hover:text-on-surface font-mono text-[11px] shrink-0"
          >
            Remove
          </button>
        </div>
      )}

      {/* Voice Name + Save */}
      <div className="flex gap-2">
        <input
          type="text"
          aria-label="Voice name"
          value={voiceName}
          onChange={e => onVoiceNameChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && sample && voiceName.trim() && !isSaving && !saveBlockedReason) onSave();
          }}
          placeholder="Voice name..."
          className="flex-1 px-3 py-2.5 bg-surface-container-lowest border border-outline/30 rounded-lg text-[13px] text-on-surface placeholder-on-surface-variant/50 outline-none focus:border-primary/40 transition-colors"
        />
        <Button
          onClick={onSave}
          variant="primary-container"
          disabled={!sample || !voiceName.trim() || isSaving || !!saveBlockedReason}
          title={!sample ? 'Upload or record a sample first' : saveBlockedReason || (!voiceName.trim() ? 'Name the voice first' : undefined)}
        >
          <Icon name="save" size={16} />
          {isSaving ? 'Saving...' : 'Save Voice Model'}
        </Button>
      </div>

      {(error || fileError) && <p role="alert" className="text-error text-xs">{error || fileError}</p>}
    </div>
  );
}
