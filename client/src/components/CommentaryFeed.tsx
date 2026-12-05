import React from 'react';
import { Radio, Volume2, VolumeX } from 'lucide-react';
import type { CommentaryItem, CommentaryStyle } from '../types';
import { playCommentaryAudio } from '../utils/audioPlayer';

interface Props {
  items: CommentaryItem[];
  style: CommentaryStyle;
  muted: boolean;
  onToggleMute: () => void;
  onChangeStyle: (style: CommentaryStyle) => void;
}

export const CommentaryFeed: React.FC<Props> = ({
  items,
  style,
  muted,
  onToggleMute,
  onChangeStyle,
}) => {
  return (
    <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-arcade font-bold text-xs uppercase tracking-wider text-cyan-300">
          <Radio className="w-3.5 h-3.5 animate-pulse" />
          Gemini AI Race Radio
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[10px] font-arcade">
            <button
              onClick={() => onChangeStyle('singlish')}
              className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                style === 'singlish'
                  ? 'bg-amber-400 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              SINGLISH
            </button>
            <button
              onClick={() => onChangeStyle('arcade')}
              className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                style === 'arcade'
                  ? 'bg-cyan-400 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              ARCADE
            </button>
          </div>

          <button
            onClick={onToggleMute}
            title={muted ? 'Unmute AI Radio' : 'Mute AI Radio'}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-slate-400 italic py-2">
          Start the race to hear live Singapore AI commentary & audio callouts!
        </p>
      ) : (
        <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className={`rounded-xl p-2.5 text-xs border transition ${
                idx === 0
                  ? 'bg-cyan-950/40 border-cyan-500/40 text-slate-100'
                  : 'bg-slate-950/60 border-slate-800/80 text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-arcade text-[10px] uppercase text-amber-300">
                  {item.speaker} • {item.eventType.replace('_', ' ')}
                </span>
                <button
                  onClick={() =>
                    playCommentaryAudio({
                      text: item.text,
                      audioBase64: item.audioBase64,
                      audioMimeType: item.audioMimeType,
                      muted: false,
                    })
                  }
                  className="text-[10px] text-cyan-300 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Volume2 className="w-3 h-3" /> Play
                </button>
              </div>
              <p className="leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
