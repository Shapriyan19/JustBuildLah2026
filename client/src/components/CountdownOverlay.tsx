import React, { useEffect, useState } from 'react';

interface Props {
  active: boolean;
  onComplete: () => void;
}

function playArcadeBeep(freq: number, durationMs: number) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Browser autoplay policy may block until user interacts
  }
}

export const CountdownOverlay: React.FC<Props> = ({ active, onComplete }) => {
  const [step, setStep] = useState<number>(3);

  useEffect(() => {
    if (!active) return;
    setStep(3);
    playArcadeBeep(440, 180);

    const t1 = window.setTimeout(() => {
      setStep(2);
      playArcadeBeep(440, 180);
    }, 800);

    const t2 = window.setTimeout(() => {
      setStep(1);
      playArcadeBeep(440, 180);
    }, 1600);

    const t3 = window.setTimeout(() => {
      setStep(0);
      playArcadeBeep(880, 420);
    }, 2400);

    const t4 = window.setTimeout(() => {
      onComplete();
    }, 3150);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [active, onComplete]);

  if (!active) return null;

  const isGo = step === 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/75 backdrop-blur-sm">
      {/* Starting Lights */}
      <div className="flex items-center gap-3 mb-6 px-5 py-3 rounded-2xl bg-slate-900 border-2 border-slate-700 shadow-2xl">
        {[3, 2, 1].map((light) => {
          const litRed = !isGo && step <= light;
          return (
            <div
              key={light}
              className={`w-10 h-10 rounded-full border-2 border-slate-950 transition-all duration-150 ${
                isGo
                  ? 'bg-emerald-400 shadow-[0_0_24px_#34d399]'
                  : litRed
                    ? 'bg-rose-500 shadow-[0_0_24px_#f43f5e]'
                    : 'bg-slate-800'
              }`}
            />
          );
        })}
      </div>

      <div
        key={step}
        className={`animate-countdown font-arcade font-bold tracking-wider drop-shadow-[0_6px_0_rgba(0,0,0,0.8)] ${
          isGo ? 'text-6xl sm:text-8xl text-emerald-400' : 'text-7xl sm:text-9xl text-amber-400'
        }`}
      >
        {isGo ? 'CHIONG!' : step}
      </div>
    </div>
  );
};
