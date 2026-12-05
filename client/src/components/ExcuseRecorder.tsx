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
  'NSL MRT delayed at Bishan',
  'PIE traffic jam',
  'Heavy rain at Tampines',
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
      setError('Mic unavailable — type or tap a quick excuse below.');
    }
  }

  return (
    <div className="rounded-2xl bg-[#181A1E] border border-[#2C3038] p-3 space-y-2.5">
      {/* Stitch-style Pill Mic Bar */}
      <div className="rounded-full bg-[#22252B] border border-[#323640] pl-3.5 pr-1.5 py-1.5 flex items-center gap-2">
        <input
          type="text"
          value={textExcuse}
          onChange={(e) => setTextExcuse(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && textExcuse.trim() && !submitting) {
              void sendExcuse({ textExcuse });
            }
          }}
          placeholder="Plead your excuse to the Steward..."
          className="flex-1 min-w-0 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
        />

        {textExcuse.trim() ? (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void sendExcuse({ textExcuse })}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-zinc-100 hover:bg-white text-[#111214] text-xs font-medium cursor-pointer transition-colors"
          >
            <Send className="w-3 h-3" /> Send
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleRecording}
            disabled={submitting}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 cursor-pointer transition-colors ${
              recording
                ? 'bg-[#D93829] text-white'
                : 'bg-zinc-100 hover:bg-white text-[#111214]'
            }`}
          >
            {recording ? <Square className="w-3 h-3 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
            {recording ? 'Stop' : 'Judge'}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_EXCUSES.map((q) => (
          <button
            key={q}
            type="button"
            disabled={submitting}
            onClick={() => void sendExcuse({ textExcuse: q })}
            className="text-[11px] px-2.5 py-1 rounded-full bg-[#22252B] hover:bg-[#2B2F37] border border-[#2F333C] text-zinc-400 hover:text-zinc-200 cursor-pointer transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {error && <p className="text-[11px] text-[#E06C65]">{error}</p>}

      {latestExcuse && (
        <div className="rounded-xl bg-[#131519] border border-[#282B33] p-2.5 text-xs">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-medium text-[#D4A039]">
              Steward Verdict · {latestExcuse.rating}/10
            </span>
            {latestExcuse.mercyGranted && (
              <span className="inline-flex items-center gap-1 text-[#4BCE97] font-medium">
                <ShieldCheck className="w-3.5 h-3.5" /> +6 Mercy Shield
              </span>
            )}
          </div>
          <p className="text-zinc-300 leading-relaxed">{latestExcuse.verdict}</p>
        </div>
      )}
    </div>
  );
};
