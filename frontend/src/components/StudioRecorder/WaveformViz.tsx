import { useEffect, useRef } from 'react';

interface Props {
  isRecording: boolean;
  stream: MediaStream | null;
}

const BAR_COUNT = 48;
const BAR_GAP_RATIO = 0.35;

export function WaveformViz({ isRecording, stream }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isRecording || !stream || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const audioCtx = new AudioContext();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.75;
    source.connect(analyser);
    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    const barColor = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();

    let animId: number;
    const draw = () => {
      animId = requestAnimationFrame(draw);
      if (!canvasRef.current) return;

      // Match canvas pixel size to its displayed (CSS) size every frame so it
      // always fills the viewport, including after container resizes.
      const dpr = window.devicePixelRatio || 1;
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      analyser.getByteFrequencyData(dataArray);
      const usable = Math.min(BAR_COUNT, dataArray.length);
      const slot = cw / usable;
      const barWidth = slot * (1 - BAR_GAP_RATIO);

      ctx.fillStyle = barColor;
      for (let i = 0; i < usable; i++) {
        const amplitude = dataArray[i] / 255;
        const barHeight = Math.max(3, amplitude * ch);
        const x = i * slot + (slot - barWidth) / 2;
        const y = (ch - barHeight) / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, Math.min(barWidth / 2, 3));
        ctx.fill();
      }
    };
    draw();

    return () => {
      cancelAnimationFrame(animId);
      audioCtx.close();
    };
  }, [isRecording, stream]);

  if (!isRecording) return null;
  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />;
}
