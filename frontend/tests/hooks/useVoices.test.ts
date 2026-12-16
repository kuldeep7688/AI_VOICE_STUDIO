import { renderHook, act, waitFor } from '@testing-library/react';
import { vi } from 'vitest';

const sample = { id: 'sample-en-female', name: 'Sample · English (female)', filename: 'en-female.wav', duration_secs: 9, created_at: '2026-12-16T00:00:00Z', audio_url: '/audio/samples/en-female.wav', builtin: true };
const mine = { id: 'v1', name: 'Mine', filename: 'v1.wav', duration_secs: 4, created_at: '2026-12-15T00:00:00Z', audio_url: '/audio/voices/v1.wav', builtin: false };
const fresh = { ...mine, id: 'v2', name: 'Fresh', filename: 'v2.wav', audio_url: '/audio/voices/v2.wav' };

vi.mock('../../src/lib/api', () => ({
  getVoices: vi.fn(async () => [sample, mine]),
  saveVoice: vi.fn(async () => fresh),
  deleteVoice: vi.fn(),
  renameVoice: vi.fn(),
}));

import { useVoices } from '../../src/hooks/useVoices';

describe('useVoices', () => {
  it('puts a newly saved voice after the built-in samples, before older voices', async () => {
    const { result } = renderHook(() => useVoices());
    await waitFor(() => expect(result.current.voices).toHaveLength(2));
    await act(async () => { await result.current.add('Fresh', new Blob()); });
    expect(result.current.voices.map(v => v.id)).toEqual(['sample-en-female', 'v2', 'v1']);
  });
});
