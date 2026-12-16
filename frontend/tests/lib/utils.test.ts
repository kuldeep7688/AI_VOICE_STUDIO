import { knobToGainDb, knobToCompRatio } from '../../src/lib/blobUtils';
import { errorMessageFromBody } from '../../src/lib/api';
import { computePeaks } from '../../src/hooks/useWaveformPeaks';
import { orderSteps } from '../../src/components/StudioRecorder/StudioRecorderScreen';

describe('knob mappings', () => {
  it('maps gain knob to -12…+12 dB with centre at 0', () => {
    expect(knobToGainDb(0)).toBe(-12);
    expect(knobToGainDb(50)).toBe(0);
    expect(knobToGainDb(100)).toBe(12);
  });
  it('maps comp knob to 1:1…8:1', () => {
    expect(knobToCompRatio(0)).toBe(1);
    expect(knobToCompRatio(100)).toBe(8);
  });
});

describe('orderSteps', () => {
  it('runs steps in pipeline order regardless of tick order', () => {
    expect(orderSteps(['revoice', 'translate', 'clean'])).toEqual(['clean', 'translate', 'revoice']);
  });
});

describe('errorMessageFromBody', () => {
  it('uses FastAPI string detail', () => {
    expect(errorMessageFromBody(400, '{"detail":"Audio exceeds 15s"}')).toBe('Audio exceeds 15s');
  });
  it('joins validation errors', () => {
    expect(errorMessageFromBody(422, '{"detail":[{"msg":"a"},{"msg":"b"}]}')).toBe('a; b');
  });
  it('falls back for non-JSON bodies', () => {
    expect(errorMessageFromBody(500, 'boom')).toBe('Server error 500: boom');
  });
});

describe('computePeaks', () => {
  it('normalises to the loudest bar', () => {
    const peaks = computePeaks(new Float32Array([0, 0.5, 0, 0.25]), 2);
    expect(peaks).toEqual([1, 0.5]);
  });
  it('handles empty input', () => {
    expect(computePeaks(new Float32Array(), 8)).toEqual([]);
  });
});
