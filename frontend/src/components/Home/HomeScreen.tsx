import type { ReactNode } from 'react';
import { useAppContext } from '../../context/AppContext';
import type { Screen } from '../../context/AppContext';
import { GlassPanel } from '../ui/GlassPanel';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { SectionLabel } from '../ui/SectionLabel';
import {
  REPO_URL, MODELS, LIMITS, LANGUAGE_NAMES, LANGUAGE_SUPPORT, SAMPLE_VOICE_SOURCES, CC_BY_URL, NVIDIA_CATALOG_URL,
} from '../../lib/projectInfo';

const FEATURES: { screen: Screen; icon: string; title: string; text: string; action: string }[] = [
  {
    screen: 'studio-recorder',
    icon: 'mic_external_on',
    title: 'Studio',
    text: 'Record or upload a take, set gain and compression, then run any mix of the pipeline steps below.',
    action: 'Open Studio',
  },
  {
    screen: 'voice-cloning',
    icon: 'settings_voice',
    title: 'Cloning',
    text: 'Save a voice from a 5–15 second sample, then type text in any of the 5 languages and hear it in that voice.',
    action: 'Open Cloning',
  },
  {
    screen: 'library',
    icon: 'library_music',
    title: 'Library',
    text: 'Play, rename and delete saved voices; play, download and delete every clip the app has made.',
    action: 'Open Library',
  },
];

const STEPS = [
  { icon: 'noise_control_off', name: 'Clean', text: 'Removes background noise (BNR). Gives you a clean copy to listen to.' },
  { icon: 'subtitles', name: 'Transcribe', text: 'Turns the original speech into text (Whisper). The language is detected for you.' },
  { icon: 'translate', name: 'Translate', text: 'Turns the speech into English text, then into your target language (Riva Translate).' },
  { icon: 'record_voice_over', name: 'Re-voice', text: 'Speaks the translation, or the transcript, in a saved voice (Magpie).' },
];

const LIMIT_ROWS: { what: string; limit: string; note: string }[] = [
  {
    what: 'Studio recording or upload',
    limit: 'about 3 minutes',
    note: `${LIMITS.uploadMB} MB file limit; the browser sends mono 16-bit WAV, usually at 48 kHz`,
  },
  {
    what: 'Clean, Transcribe, Translate, Re\u2011voice', // non-breaking hyphen
    limit: 'no limit of their own',
    note: 'long audio goes to Whisper in 25 s pieces; a 170 s take ran all 4 steps in 38 s',
  },
  {
    what: 'Voice sample (Cloning)',
    limit: `${LIMITS.voiceSampleSecs} seconds`,
    note: '5–15 s of clear speech works best; longer samples don’t clone better',
  },
  {
    what: 'Text to speak (Cloning)',
    limit: `${LIMITS.ttsChars.toLocaleString('en-US')} characters`,
    note: 'about 5 minutes of speech',
  },
  {
    what: 'Languages',
    limit: '5',
    note: `${LANGUAGE_NAMES} (see Languages above)`,
  },
  {
    what: 'NVIDIA API',
    limit: 'free trial key',
    note: 'rate-limited; at busy times a step can fail with “rate limit reached”. Wait a moment and run it again',
  },
];

function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
      {children}
    </a>
  );
}

function Yes() {
  return <Icon name="check" size={16} className="text-(--voice-green)" />;
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h3 id={id} className="text-[18px] font-bold text-on-surface">{title}</h3>
      {children}
    </section>
  );
}

export function HomeScreen() {
  const { setActiveScreen } = useAppContext();

  return (
    <div className="max-w-5xl space-y-10">
      {/* Hero */}
      <GlassPanel className="p-8 space-y-5">
        <SectionLabel>AI Voice Studio</SectionLabel>
        <h2 className="font-heading text-[28px] leading-tight font-bold text-on-surface max-w-3xl">
          Record, clone, clean, transcribe, translate and re-voice speech
        </h2>
        <p className="text-[14px] leading-relaxed text-on-surface-variant max-w-3xl">
          A local studio for NVIDIA’s hosted speech models. Record yourself, then hear the same words
          cleaned up, written down, translated, or spoken again in a cloned voice. Your audio and voices stay
          on this machine; only the processing runs on NVIDIA’s API.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button variant="primary" onClick={() => setActiveScreen('studio-recorder')}>
            <Icon name="mic_external_on" size={18} />
            Start in the Studio
          </Button>
          <Button variant="secondary" onClick={() => setActiveScreen('voice-cloning')}>
            <Icon name="settings_voice" size={18} />
            Clone your voice
          </Button>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-press inline-flex items-center gap-2 px-4 py-2 text-sm rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
          >
            <Icon name="code" size={18} />
            View on GitHub
            <Icon name="open_in_new" size={14} />
          </a>
        </div>
      </GlassPanel>

      <section
        aria-labelledby="home-nvidia"
        className="rounded-xl border border-primary/30 bg-primary-container/20 p-5 flex gap-4"
      >
        <Icon name="favorite" size={22} className="text-primary shrink-0 mt-0.5" />
        <div className="space-y-1.5">
          <h3 id="home-nvidia" className="text-[15px] font-bold text-on-surface">Built on NVIDIA’s free API</h3>
          <p className="text-[13px] leading-relaxed text-on-surface-variant">
            This project is possible because NVIDIA offers its speech models to developers for free through
            the API Catalog at <ExtLink href={NVIDIA_CATALOG_URL}>build.nvidia.com</ExtLink>. Speech recognition,
            translation, voice cloning and noise removal all run on NVIDIA’s hosted endpoints, so you need no GPU,
            no model downloads and no paid plan, just a free developer key. Thank you, NVIDIA.
          </p>
        </div>
      </section>

      <Section id="home-features" title="What you can do">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {FEATURES.map(f => (
            <GlassPanel key={f.screen} className="p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Icon name={f.icon} size={20} className="text-primary" />
                <h4 className="text-[15px] font-bold text-on-surface">{f.title}</h4>
              </div>
              <p className="text-[13px] leading-relaxed text-on-surface-variant flex-1">{f.text}</p>
              <Button variant="secondary" className="self-start" onClick={() => setActiveScreen(f.screen)}>
                {f.action}
                <Icon name="arrow_forward" size={16} />
              </Button>
            </GlassPanel>
          ))}
        </div>
      </Section>

      <Section id="home-pipeline" title="How the Studio pipeline works">
        <p className="text-[13px] text-on-surface-variant">
          Tick any steps; they always run in this order. Transcribe and Translate read your original recording,
          not the cleaned one, because noise removal can blur words.
        </p>
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {STEPS.map((s, i) => (
            <li key={s.name}>
              <GlassPanel className="p-4 h-full space-y-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-primary">{i + 1}</span>
                  <Icon name={s.icon} size={18} className="text-on-surface" />
                  <span className="text-[14px] font-bold text-on-surface">{s.name}</span>
                </div>
                <p className="text-[12px] leading-relaxed text-on-surface-variant">{s.text}</p>
              </GlassPanel>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="home-models" title="Models">
        <p className="text-[13px] text-on-surface-variant">
          All four are hosted in the NVIDIA API Catalog and called over gRPC with a free developer key from
          build.nvidia.com.
        </p>
        <GlassPanel className="overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-outline/20 font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                <th className="px-4 py-2.5 font-medium">Model</th>
                <th className="px-4 py-2.5 font-medium">What it does here</th>
                <th className="px-4 py-2.5 font-medium">Used by</th>
              </tr>
            </thead>
            <tbody>
              {MODELS.map(m => (
                <tr key={m.id} className="border-b border-outline/10 last:border-0">
                  <td className="px-4 py-3 align-top">
                    <a
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[12px] text-primary hover:underline"
                    >
                      <span>{m.id}</span>
                      <Icon name="open_in_new" size={12} />
                    </a>
                    <div className="text-[11px] text-on-surface-variant">{m.vendor}</div>
                  </td>
                  <td className="px-4 py-3 align-top text-on-surface">{m.job}</td>
                  <td className="px-4 py-3 align-top text-on-surface-variant whitespace-nowrap">{m.usedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassPanel>
      </Section>

      <Section id="home-languages" title="Languages">
        <p className="text-[13px] text-on-surface-variant">
          Five languages work end to end. Transcribe detects the spoken language for you, Translate works between
          any two of them, and any voice (yours or a sample) can speak all five.
        </p>
        <GlassPanel className="overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-outline/20 font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                <th scope="col" className="px-4 py-2.5 font-medium">Language</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Transcribe</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Translate</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Clone &amp; re-voice</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Sample voice</th>
              </tr>
            </thead>
            <tbody>
              {LANGUAGE_SUPPORT.map(l => (
                <tr key={l.id} className="border-b border-outline/10 last:border-0">
                  <th scope="row" className="px-4 py-2.5 font-medium text-on-surface">{l.label}</th>
                  <td className="px-4 py-2.5">{l.transcribe && <Yes />}</td>
                  <td className="px-4 py-2.5">{l.translate && <Yes />}</td>
                  <td className="px-4 py-2.5">{l.clone && <Yes />}</td>
                  <td className="px-4 py-2.5 text-on-surface-variant">{l.sampleVoices}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassPanel>
      </Section>

      <Section id="home-samples" title="Sample voices">
        <p className="text-[13px] leading-relaxed text-on-surface-variant">
          Five ready-made voices ship with the app, so you can clone straight away without recording anything.
          They are 8–10 second clips of volunteer readers from LibriVox’s public-domain audiobooks, taken from
          these research datasets and used under the{' '}
          <ExtLink href={CC_BY_URL}>CC BY 4.0</ExtLink> license (trimmed, resampled and volume-matched). Each
          voice’s exact source is shown when you hover its card in the Library.
        </p>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SAMPLE_VOICE_SOURCES.map(src => (
            <li key={src.name}>
              <GlassPanel className="p-4 space-y-1">
                <ExtLink href={src.url}>{src.name}</ExtLink>
                <p className="text-[12px] text-on-surface-variant">{src.authors} · {src.voices}</p>
              </GlassPanel>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="home-limits" title="Limits">
        <GlassPanel className="overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <tbody>
              {LIMIT_ROWS.map(r => (
                <tr key={r.what} className="border-b border-outline/10 last:border-0">
                  <th scope="row" className="px-4 py-3 align-top font-medium text-on-surface w-[34%]">{r.what}</th>
                  <td className="px-4 py-3 align-top font-mono text-[12px] text-primary whitespace-nowrap">{r.limit}</td>
                  <td className="px-4 py-3 align-top text-on-surface-variant">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassPanel>
      </Section>
    </div>
  );
}
