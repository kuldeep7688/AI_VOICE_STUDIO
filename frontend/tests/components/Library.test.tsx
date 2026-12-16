import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { VoiceCard } from '../../src/components/Library/VoiceCard';
import { ErrorBanner } from '../../src/components/common/ErrorBanner';
import { ClonedVoicePicker } from '../../src/components/VoiceCloning/ClonedVoicePicker';

const voice = { id: 'v1', name: 'Daniel', filename: 'v1.wav', duration_secs: 4.3, created_at: '2026-12-15T00:00:00Z', audio_url: '/audio/voices/v1.wav', builtin: false };
const sample = { id: 'sample-fr-female', name: 'Sample · French (female)', filename: 'fr-female.wav', duration_secs: 8.5, created_at: '2026-12-16T00:00:00Z', audio_url: '/audio/samples/fr-female.wav', builtin: true, attribution: 'Multilingual LibriSpeech (MLS), speaker 2154. CC BY 4.0.' };

describe('VoiceCard', () => {
  const card = (props: Partial<React.ComponentProps<typeof VoiceCard>> = {}) =>
    render(<VoiceCard {...voice} colorIndex={0} onPlay={() => {}} onDelete={() => {}} onRename={async () => {}} {...props} />);

  it('delete passes id and name; play passes the voice URL', () => {
    const onDelete = vi.fn();
    const onPlay = vi.fn();
    card({ onDelete, onPlay });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Daniel' }));
    expect(onDelete).toHaveBeenCalledWith('v1', 'Daniel');
    fireEvent.click(screen.getByRole('button', { name: 'Play Daniel' }));
    expect(onPlay).toHaveBeenCalledWith('/audio/voices/v1.wav', 'Daniel');
  });

  it('rename: Enter saves the trimmed new name and never deletes', async () => {
    const onRename = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn();
    card({ onRename, onDelete });
    fireEvent.click(screen.getByRole('button', { name: 'Rename Daniel' }));
    const input = screen.getByRole('textbox', { name: 'Voice name' });
    expect(input).toHaveValue('Daniel');
    fireEvent.change(input, { target: { value: '  Narrator ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByRole('textbox')).not.toBeInTheDocument());
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(onRename).toHaveBeenCalledWith('v1', 'Narrator');
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('rename: Escape, a blank name or the same name changes nothing', () => {
    const onRename = vi.fn();
    card({ onRename });
    for (const [value, key] of [['Other', 'Escape'], ['   ', 'Enter'], ['Daniel', 'Enter']]) {
      fireEvent.click(screen.getByRole('button', { name: 'Rename Daniel' }));
      const input = screen.getByRole('textbox', { name: 'Voice name' });
      fireEvent.change(input, { target: { value } });
      fireEvent.keyDown(input, { key });
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    }
    expect(onRename).not.toHaveBeenCalled();
  });

  it('a built-in sample plays from its own URL, shows its credit, and cannot be renamed or deleted', () => {
    const onPlay = vi.fn();
    render(<VoiceCard {...sample} colorIndex={0} onPlay={onPlay} onDelete={() => {}} onRename={async () => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play Sample · French (female)' }));
    expect(onPlay).toHaveBeenCalledWith('/audio/samples/fr-female.wav', 'Sample · French (female)');
    expect(screen.queryByRole('button', { name: /^Rename/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
    expect(screen.getByText('8.5s · built in')).toBeInTheDocument();
    const label = screen.getByText(/Sample voice · CC BY 4.0/);
    expect(label).toHaveAttribute('title', sample.attribution);
  });

  it('rename: a server error is shown and the field stays open', async () => {
    const onRename = vi.fn().mockRejectedValue(new Error('Voice name is too long'));
    card({ onRename });
    fireEvent.click(screen.getByRole('button', { name: 'Rename Daniel' }));
    const input = screen.getByRole('textbox', { name: 'Voice name' });
    fireEvent.change(input, { target: { value: 'New' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Voice name is too long');
    expect(screen.getByRole('textbox', { name: 'Voice name' })).toBeInTheDocument();
  });
});

describe('ErrorBanner', () => {
  it('announces and dismisses', () => {
    const onDismiss = vi.fn();
    render(<ErrorBanner message="Speech recognition failed" onDismiss={onDismiss} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Speech recognition failed');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss error' }));
    expect(onDismiss).toHaveBeenCalled();
  });
});

describe('ClonedVoicePicker', () => {
  it('renders the voices it is given and marks the selection', () => {
    render(<ClonedVoicePicker voices={[voice]} selectedId="v1" onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: /Daniel/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
