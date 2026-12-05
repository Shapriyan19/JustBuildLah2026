import React, { useRef, useState } from 'react';
import { Mic, Send, ShieldCheck, Square } from 'lucide-react';
import type { ExcuseResult } from '../types';

interface Props {
  roomCode: string;
  playerId: string;
  playerName: string;
  latestExcuse?: ExcuseResult;
  onSubmitted: () => void;
}

const QUICK_EXCUSES = [
  'NSL MRT train delayed at Bishan!',
  'Stuck in heavy PIE traffic jam!',
  'Sudden Singapore downpour, waiting for shelter!',
];

export const ExcuseRecorder: React.FC<Props> = ({
  roomCode,
  playerId,
  playerName,
  latestExcuse,
  onSubmitted,
}) => {
  const [recording, setRecording] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [textExcuse, setTextExcuse] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  async function sendExcuse(payload: {
    audioBase64?: string;
    audioMimeType?: string;
    textExcuse?: string;
  }) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/excuse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId,
          playerName,
          ...payload,
        }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || 'Failed to submit excuse');
      }
      setTextExcuse('');
      onSubmitted();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleRecording() {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result as string;
          const base64 = dataUrl.split(',')[1];
          if (base64) {
            void sendExcuse({ audioBase64: base64, audioMimeType: mimeType });
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Mic unavailable — type or tap a quick excuse below!');
    }
  }

  return (
    <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="font-arcade font-bold text-xs uppercase tracking-wider text-rose-300">
          Running Late? Plead to Gemini Steward
        </span>
        <span className="text-[10px] text-slate-400">Win +6 Mercy Shield</span>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={toggleRecording}
          disabled={submitting}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-arcade font-bold text-xs shrink-0 cursor-pointer transition ${
            recording
              ? 'bg-rose-500 text-white animate-pulse'
              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
          }`}
        >
          {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          {recording ? 'STOP' : 'VOICE'}
        </button>

        <input
          type="text"
          value={textExcuse}
          onChange={(e) => setTextExcuse(e.target.value)}
          placeholder="Or type your excuse..."
          className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
        />

        <button
          disabled={submitting || !textExcuse.trim()}
          onClick={() => void sendExcuse({ textExcuse })}
          className="p-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_EXCUSES.map((q) => (
          <button
            key={q}
            disabled={submitting}
            onClick={() => void sendExcuse({ textExcuse: q })}
            className="text-[10px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            "{q}"
          </button>
        ))}
      </div>

      {error && <p className="text-[11px] text-rose-400">{error}</p>}

      {latestExcuse && (
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2 text-xs">
          <div className="flex items-center justify-between text-[10px] mb-1">
            <span className="font-semibold text-amber-300">
              Steward Verdict ({latestExcuse.rating}/10)
            </span>
            {latestExcuse.mercyGranted && (
              <span className="inline-flex items-center gap-0.5 text-emerald-400 font-bold">
                <ShieldCheck className="w-3 h-3" /> Mercy Shield Granted!
              </span>
            )}
          </div>
          <p className="text-slate-200">{latestExcuse.verdict}</p>
        </div>
      )}
    </div>
  );
};
