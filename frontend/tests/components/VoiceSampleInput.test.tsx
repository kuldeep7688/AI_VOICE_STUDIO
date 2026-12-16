import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { VoiceSampleInput } from '../../src/components/VoiceCloning/VoiceSampleInput';
import type { Sample } from '../../src/components/VoiceCloning/VoiceSampleInput';

function Harness() {
  const [sample, setSample] = useState<Sample | null>(null);
  const [name, setName] = useState('');
  return (
    <VoiceSampleInput
      sample={sample}
      onSampleChange={setSample}
      voiceName={name}
      onVoiceNameChange={setName}
      onSave={() => {}}
      isSaving={false}
    />
  );
}

const wav = (name: string) => new File(['RIFF'], name, { type: 'audio/wav' });

describe('VoiceSampleInput', () => {
  it('confirms an uploaded file, and a second upload replaces it', () => {
    render(<Harness />);
    const input = screen.getByTestId('sample-file-input');
    fireEvent.change(input, { target: { files: [wav('first.wav')] } });
    expect(screen.getByText('first.wav')).toBeInTheDocument();
    fireEvent.change(input, { target: { files: [wav('second.wav')] } });
    expect(screen.getByText('second.wav')).toBeInTheDocument();
    expect(screen.queryByText('first.wav')).not.toBeInTheDocument();
  });

  it('accepts drag & drop', () => {
    render(<Harness />);
    fireEvent.drop(screen.getByRole('button', { name: 'Upload a voice sample' }), {
      dataTransfer: { files: [wav('dropped.wav')] },
    });
    expect(screen.getByText('dropped.wav')).toBeInTheDocument();
  });

  it('rejects non-audio files', () => {
    render(<Harness />);
    fireEvent.change(screen.getByTestId('sample-file-input'), {
      target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('not an audio file');
  });

  it('enables Save only with a sample and a name', () => {
    render(<Harness />);
    const save = screen.getByRole('button', { name: /Save Voice Model/ });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByTestId('sample-file-input'), { target: { files: [wav('a.wav')] } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Voice name' }), { target: { value: 'Me' } });
    expect(save).toBeEnabled();
  });
});
