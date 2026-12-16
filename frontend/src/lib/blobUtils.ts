export function blobToUrl(blob: Blob): string {
  return URL.createObjectURL(blob);
}

export function revokeBlobUrl(url: string): void {
  URL.revokeObjectURL(url);
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function writeWavString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export interface ProcessingOptions {
  /** Make-up gain in dB applied before compression (0 = unchanged). */
  gainDb?: number;
  /** Compression ratio N for N:1 (1 = no compression). */
  compRatio?: number;
}

/** Map a 0–100 knob position to gain in dB (-12…+12, 50 = 0 dB). */
export function knobToGainDb(pct: number): number {
  return Math.round(((pct - 50) / 50) * 12);
}

/** Map a 0–100 knob position to a compression ratio (1:1…8:1). */
export function knobToCompRatio(pct: number): number {
  return Math.round((1 + (pct / 100) * 7) * 10) / 10;
}

async function applyProcessing(
  samples: Float32Array,
  sampleRate: number,
  { gainDb = 0, compRatio = 1 }: ProcessingOptions,
): Promise<Float32Array> {
  if (gainDb === 0 && compRatio <= 1) return samples;
  const ctx = new OfflineAudioContext(1, samples.length, sampleRate);
  const buf = ctx.createBuffer(1, samples.length, sampleRate);
  buf.copyToChannel(new Float32Array(samples), 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  gain.gain.value = Math.pow(10, gainDb / 20);
  let tail: AudioNode = gain;
  src.connect(gain);
  if (compRatio > 1) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 12;
    comp.ratio.value = Math.min(20, compRatio);
    comp.attack.value = 0.005;
    comp.release.value = 0.15;
    gain.connect(comp);
    tail = comp;
  }
  tail.connect(ctx.destination);
  src.start();
  const rendered = await ctx.startRendering();
  return new Float32Array(rendered.getChannelData(0));
}

export async function blobToWav(audioBlob: Blob, processing: ProcessingOptions = {}): Promise<Blob> {
  const arrayBuffer = await audioBlob.arrayBuffer();
  const audioContext = new AudioContext();
  let sampleRate: number;
  let samples: Float32Array;
  try {
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    sampleRate = audioBuffer.sampleRate;
    // Copy before close(): getChannelData() is a live view that close() zeroes.
    samples = new Float32Array(audioBuffer.getChannelData(0));
  } finally {
    await audioContext.close();
  }
  samples = await applyProcessing(samples, sampleRate, processing);

  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const dataLength = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  writeWavString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeWavString(view, 8, 'WAVE');

  writeWavString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, bitsPerSample, true);

  writeWavString(view, 36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
