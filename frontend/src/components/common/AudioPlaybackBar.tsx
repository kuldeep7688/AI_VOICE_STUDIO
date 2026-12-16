import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { formatDuration } from '../../lib/blobUtils';
import { Icon } from '../ui/Icon';

interface Props {
  audioUrl: string | null;
  autoPlay?: boolean;
  /** Human-readable name; defaults to the file name. */
  title?: string;
  onClose?: () => void;
}

export function AudioPlaybackBar({ audioUrl, autoPlay = false, title, onClose }: Props) {
  const { isPlaying, duration, currentTime, play, pause, seek } = useAudioPlayer(audioUrl, { autoPlay });

  if (!audioUrl) return null;
  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const name = title ?? decodeURIComponent(audioUrl.split('/').pop() ?? '');

  return (
    <div className="flex items-center gap-4 p-3 bg-surface-container border border-outline/30 rounded-xl shadow-lg">
      <button
        onClick={isPlaying ? pause : play}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        className="btn-press w-10 h-10 flex items-center justify-center bg-primary hover:brightness-110 rounded-full text-on-primary shrink-0"
      >
        <Icon name={isPlaying ? 'pause' : 'play_arrow'} size={22} filled />
      </button>
      <span className="font-mono text-[12px] text-on-surface truncate max-w-56 hidden md:block" title={name}>
        {name}
      </span>
      <div className="flex-1">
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
      </div>
      <span className="font-mono text-[11px] text-on-surface-variant tabular-nums w-20 text-right shrink-0">
        {formatDuration(currentTime)} / {formatDuration(duration)}
      </span>
      {onClose && (
        <button
          onClick={onClose}
          aria-label="Close player"
          className="btn-press w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high shrink-0"
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}
