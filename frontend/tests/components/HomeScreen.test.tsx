import { render, screen, fireEvent, within } from '@testing-library/react';
import App from '../../src/App';
import { REPO_URL, MODELS, LIMITS } from '../../src/lib/projectInfo';

describe('Home screen', () => {
  it('is the screen the app opens on', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /Record, clone, clean, transcribe, translate and re-voice/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Home' })).toHaveClass('font-bold');
  });

  it('links to the GitHub repo in a new tab', () => {
    render(<App />);
    const link = screen.getByRole('link', { name: /View on GitHub/ });
    expect(link).toHaveAttribute('href', REPO_URL);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(REPO_URL).toBe('https://github.com/kuldeep7688/AI_VOICE_STUDIO');
  });

  it('lists all four NVIDIA models with their catalog pages', () => {
    render(<App />);
    const models = screen.getByRole('region', { name: 'Models' });
    expect(MODELS).toHaveLength(4);
    for (const m of MODELS) {
      const link = within(models).getByRole('link', { name: new RegExp(m.id) });
      expect(link).toHaveAttribute('href', expect.stringMatching(/^https:\/\/build\.nvidia\.com\//));
    }
    for (const id of ['magpie-tts-zeroshot', 'whisper-large-v3', 'riva-translate-1.6b', 'bnr']) {
      expect(within(models).getByText(id)).toBeInTheDocument();
    }
  });

  it('shows the limits', () => {
    render(<App />);
    const limits = screen.getByRole('region', { name: 'Limits' });
    expect(within(limits).getByText(/about 3 minutes/)).toBeInTheDocument();
    expect(within(limits).getByText(`${LIMITS.voiceSampleSecs} seconds`)).toBeInTheDocument();
    expect(within(limits).getByText(/5,000 characters/)).toBeInTheDocument();
    expect(within(limits).getByText(/English, French, Spanish, German, Hindi/)).toBeInTheDocument();
  });

  it('buttons open the matching screens', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Studio' }));
    expect(screen.getAllByText('Studio Recorder').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Cloning' }));
    expect(screen.getByText('Voice Cloning Workshop')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Library' }));
    expect(screen.getAllByText('Asset Library').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start in the Studio' }));
    expect(screen.getAllByText('Studio Recorder').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clone your voice' }));
    expect(screen.getByText('Voice Cloning Workshop')).toBeInTheDocument();
  });
});

describe('Home screen: credits and languages', () => {
  it('thanks NVIDIA for the free API that makes the project possible', () => {
    render(<App />);
    const thanks = screen.getByRole('region', { name: /Built on NVIDIA/ });
    expect(thanks).toHaveTextContent(/free/i);
    expect(within(thanks).getByRole('link', { name: /build\.nvidia\.com/ })).toHaveAttribute('href', 'https://build.nvidia.com');
  });

  it('lists the supported languages and what each feature does with them', () => {
    render(<App />);
    const langs = screen.getByRole('region', { name: 'Languages' });
    for (const name of ['English', 'French', 'Spanish', 'German', 'Hindi']) {
      expect(within(langs).getByRole('rowheader', { name })).toBeInTheDocument();
    }
    for (const col of ['Transcribe', 'Translate', 'Clone & re-voice', 'Sample voice']) {
      expect(within(langs).getByRole('columnheader', { name: col })).toBeInTheDocument();
    }
  });

  it('credits the sample voices under CC BY 4.0', () => {
    render(<App />);
    const credits = screen.getByRole('region', { name: 'Sample voices' });
    expect(within(credits).getByRole('link', { name: 'LibriTTS-R' })).toHaveAttribute('href', 'https://www.openslr.org/141/');
    expect(within(credits).getByRole('link', { name: 'Multilingual LibriSpeech' })).toHaveAttribute('href', 'https://www.openslr.org/94/');
    expect(within(credits).getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/');
  });
});
