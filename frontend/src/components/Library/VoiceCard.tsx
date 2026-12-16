import { useRef, useState } from 'react';
import { GlassPanel } from '../ui/GlassPanel';
import { Icon } from '../ui/Icon';
import { WaveformBars } from '../ui/WaveformBars';
import { useWaveformPeaks } from '../../hooks/useWaveformPeaks';

interface Props {
  id: string;
  name: string;
  audio_url: string;
  builtin?: boolean;
  attribution?: string | null;
  duration_secs: number;
  created_at: string;
  colorIndex: number;
  isPlaying?: boolean;
  onPlay: (url: string, title: string) => void;
  onDelete: (id: string, name: string) => void;
  /** Resolves when saved; rejects with a readable message on failure. */
  onRename: (id: string, name: string) => Promise<void>;
}

const COLOR_VALUES = ['var(--voice-green)', 'var(--voice-blue)', 'var(--voice-purple)', 'var(--voice-orange)'];
const PLACEHOLDER = Array.from({ length: 24 }, () => 0.08);

export function VoiceCard({
  id, name, audio_url: audioUrl, builtin = false, attribution, duration_secs, created_at, colorIndex, isPlaying = false, onPlay, onDelete, onRename,
}: Props) {
  const color = COLOR_VALUES[colorIndex % COLOR_VALUES.length];
  const date = new Date(created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const shape = useWaveformPeaks(audioUrl, 24);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false); // Enter and the blur that follows must not save twice

  const startEdit = () => { setDraft(name); setError(null); setEditing(true); };
  const cancel = () => { setEditing(false); setError(null); };
  const commit = async () => {
    if (busy.current) return;
    const next = draft.trim();
    if (!next || next === name) { cancel(); return; }
    busy.current = true;
    try {
      await onRename(id, next);
      setEditing(false);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rename failed');
    } finally {
      busy.current = false;
    }
  };

  return (
    <GlassPanel className="p-4 space-y-3 group relative overflow-hidden">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)` }}
          >
            <Icon name="graphic_eq" size={20} className="text-on-surface" />
          </div>
          <div className="min-w-0 flex-1">
            {editing ? (
              <input
                autoFocus
                aria-label="Voice name"
                value={draft}
                maxLength={100}
                onChange={e => { setDraft(e.target.value); setError(null); }}
                onFocus={e => e.currentTarget.select()}
                onKeyDown={e => {
                  if (e.key === 'Enter') { e.preventDefault(); void commit(); }
                  if (e.key === 'Escape') { e.preventDefault(); cancel(); }
                }}
                onBlur={() => { if (!error) void commit(); }}
                className="w-full bg-surface-container-high border border-primary/50 rounded-md px-2 py-0.5 text-[14px] font-bold text-on-surface focus:outline-none focus:border-primary"
              />
            ) : (
              <p className="text-[14px] font-bold text-on-surface truncate" title={name}>{name}</p>
            )}
            {builtin ? (
              <span
                className="text-[10px] font-mono text-primary uppercase tracking-wider cursor-help"
                title={attribution ?? undefined}
              >
                Sample voice · CC BY 4.0
              </span>
            ) : (
              <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider">Voice Model</span>
            )}
          </div>
        </div>
        {!builtin && (
        <div className="flex items-center gap-0.5 shrink-0">
        <button
          onClick={startEdit}
          className="btn-press w-7 h-7 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-all opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          aria-label={`Rename ${name}`}
          title="Rename voice"
        >
          <Icon name="edit" size={14} />
        </button>
        <button
          onClick={() => onDelete(id, name)}
          className="btn-press w-7 h-7 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-error hover:bg-error/10 transition-all opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          aria-label={`Delete ${name}`}
          title="Delete voice"
        >
          <Icon name="delete" size={14} />
        </button>
        </div>
        )}
      </div>
      {error && <p role="alert" className="text-[11px] text-error -mt-1">{error}</p>}

      <div className="flex items-center gap-3">
        <button
          onClick={() => onPlay(audioUrl, name)}
          aria-label={`${isPlaying ? 'Playing' : 'Play'} ${name}`}
          className="btn-press w-10 h-10 rounded-full bg-primary flex items-center justify-center text-on-primary shrink-0 hover:brightness-110 transition-all"
        >
          <Icon name={isPlaying ? 'graphic_eq' : 'play_arrow'} size={20} filled />
        </button>
        <div className="flex-1">
          <WaveformBars bars={shape?.peaks ?? PLACEHOLDER} color={color} height={32} />
        </div>
      </div>

      <p className="text-[10px] font-mono text-on-surface-variant">
        {duration_secs.toFixed(1)}s · {builtin ? 'built in' : date}
      </p>
    </GlassPanel>
  );
}
