import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { formatDuration } from '../../lib/blobUtils';
import { Icon } from '../ui/Icon';

interface Props {
  audioUrl: string | null;
  /** File name offered when exporting; omit to hide the Export button. */
  downloadName?: string;
  exportLabel?: string;
  autoPlay?: boolean;
}

export function AudioPlayer({ audioUrl, downloadName, exportLabel = 'Export', autoPlay = false }: Props) {
  const { isPlaying, duration, currentTime, volume, play, pause, seek, skip, setVolume } =
    useAudioPlayer(audioUrl, { autoPlay });

  if (!audioUrl) return null;

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="glass-panel rounded-xl p-4">
      <div className="space-y-3">
        {/* Seek bar */}
        <input
          type="range"
          aria-label="Seek"
          min={0}
          max={duration || 0}
          step={0.01}
          value={Math.min(currentTime, duration || 0)}
          onChange={e => seek(Number(e.target.value))}
          className="w-full h-1 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary"
          style={{
            background: `linear-gradient(to right, var(--primary) ${progress}%, color-mix(in srgb, var(--outline) 30%, transparent) ${progress}%)`,
          }}
        />

        {/* Controls row */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <button
              onClick={() => skip(-5)}
              aria-label="Back 5 seconds"
              title="Back 5 seconds"
              className="btn-press text-on-surface-variant hover:text-on-surface transition-colors"
            >
              <Icon name="replay_5" size={20} />
            </button>
            <button
              onClick={isPlaying ? pause : play}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="btn-press w-10 h-10 flex items-center justify-center bg-primary hover:brightness-110 rounded-full text-on-primary transition-all"
            >
              <Icon name={isPlaying ? 'pause' : 'play_arrow'} size={22} filled />
            </button>
            <button
              onClick={() => skip(5)}
              aria-label="Forward 5 seconds"
              title="Forward 5 seconds"
              className="btn-press text-on-surface-variant hover:text-on-surface transition-colors"
            >
              <Icon name="forward_5" size={20} />
            </button>
          </div>

          <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>

          <div className="flex items-center gap-2">
            <Icon name="volume_up" size={16} className="text-on-surface-variant" />
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={e => setVolume(Number(e.target.value))}
              className="w-20 h-1 bg-outline/30 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary"
            />
          </div>

          {downloadName && (
            <a
              href={audioUrl}
              download={downloadName}
              className="btn-press flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline/30 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors text-[12px] font-mono whitespace-nowrap"
            >
              <Icon name="download" size={14} />
              {exportLabel}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
