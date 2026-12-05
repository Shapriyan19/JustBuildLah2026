import React, { useEffect, useRef, useState } from 'react';
import { playTone } from '../utils/audioPlayer';

interface Props {
  active: boolean;
  onComplete: () => void;
}

export const CountdownOverlay: React.FC<Props> = ({ active, onComplete }) => {
  const [step, setStep] = useState<number>(3);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!active) return;
    setStep(3);
    playTone(440, 170, 0, 'square', 0.07);

    const t1 = window.setTimeout(() => {
      setStep(2);
      playTone(440, 170, 0, 'square', 0.07);
    }, 750);

    const t2 = window.setTimeout(() => {
      setStep(1);
      playTone(440, 170, 0, 'square', 0.07);
    }, 1500);

    const t3 = window.setTimeout(() => {
      setStep(0);
      playTone(880, 380, 0, 'square', 0.09);
    }, 2250);

    const t4 = window.setTimeout(() => {
      onCompleteRef.current();
    }, 2950);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [active]);

  if (!active) return null;

  const isGo = step === 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#111214]/80 backdrop-blur-sm pointer-events-none">
      {/* Starting Lights */}
      <div className="flex items-center gap-3 mb-6 px-5 py-3 rounded-2xl bg-[#181A1E] border border-[#2C3038] shadow-2xl">
        {[3, 2, 1].map((light) => {
          const litRed = !isGo && step <= light;
          return (
            <div
              key={light}
              className={`w-9 h-9 rounded-full border border-[#111214] transition-all duration-150 ${
                isGo
                  ? 'bg-[#4BCE97] shadow-[0_0_16px_rgba(75,206,151,0.6)]'
                  : litRed
                    ? 'bg-[#D93829] shadow-[0_0_16px_rgba(217,56,41,0.6)]'
                    : 'bg-[#252830]'
              }`}
            />
          );
        })}
      </div>

      <div
        key={step}
        className={`animate-countdown font-arcade font-bold tracking-wider ${
          isGo ? 'text-6xl sm:text-8xl text-[#4BCE97]' : 'text-7xl sm:text-9xl text-[#D4A039]'
        }`}
      >
        {isGo ? 'CHIONG!' : step}
      </div>
    </div>
  );
};
