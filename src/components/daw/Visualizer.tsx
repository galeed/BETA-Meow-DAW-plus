import { useEffect, useRef } from "react";
import { getAnalyser } from "@/lib/audio/engine";

const BARS = 36;

export function Visualizer() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const bars = Array.from(root.querySelectorAll<HTMLElement>("[data-bar]"));
    const data = new Uint8Array(128);
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const analyser = getAnalyser();
      if (analyser) {
        analyser.getByteFrequencyData(data.subarray(0, Math.min(data.length, analyser.frequencyBinCount)));
      }
      for (let i = 0; i < bars.length; i += 1) {
        const idx = Math.min(data.length - 1, Math.floor((i / bars.length) * data.length * 0.72));
        const v = analyser ? (data[idx] ?? 0) / 255 : 0.12 + (i % 6) * 0.03;
        bars[i].style.transform = `scaleY(${Math.max(0.08, v)})`;
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      ref={ref}
      className="flex h-24 items-end gap-1 overflow-hidden rounded-xl border border-line bg-ink px-3 py-3 lg:h-32"
      aria-hidden="true"
    >
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} data-bar className="h-full min-w-0 flex-1 origin-bottom rounded-sm bg-primary" />
      ))}
    </div>
  );
}
