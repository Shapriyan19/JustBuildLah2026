import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Volume2, VolumeX } from 'lucide-react';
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
  const [expanded, setExpanded] = useState(false);
  const latest = items[0];

  return (
    <div className="rounded-2xl bg-[#181A1E] border border-[#2C3038] p-3 space-y-2.5">
      {/* Compact Stitch-style Race Radio Bar */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (latest && !muted) {
              playCommentaryAudio({
                text: latest.text,
                audioBase64: latest.audioBase64,
                audioMimeType: latest.audioMimeType,
                muted: false,
                immediate: true,
              });
            } else {
              onToggleMute();
            }
          }}
          title={muted ? 'Unmute Race Radio' : 'Replay Latest Commentary'}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors border ${
            muted
              ? 'bg-[#22252B] border-[#323640] text-zinc-400 hover:text-zinc-200'
              : 'bg-zinc-100 border-zinc-200 text-[#111214] hover:bg-white'
          }`}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-arcade text-[11px] font-bold tracking-wider uppercase text-zinc-300">
                Race Radio
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#4BCE97]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4BCE97]" />
                LIVE
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex rounded-lg bg-[#111214] p-0.5 border border-[#2C3038] text-[10px] font-medium">
                <button
                  type="button"
                  onClick={() => onChangeStyle('singlish')}
                  className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                    style === 'singlish'
                      ? 'bg-[#2A2D35] text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Singlish
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStyle('arcade')}
                  className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                    style === 'arcade'
                      ? 'bg-[#2A2D35] text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Arcade
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleMute}
                title={muted ? 'Unmute' : 'Mute'}
                className="p-1.5 rounded-lg bg-[#22252B] hover:bg-[#2B2F37] text-zinc-400 hover:text-zinc-200 cursor-pointer transition-colors"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <p className="text-xs text-zinc-300 mt-0.5 line-clamp-2 leading-relaxed">
            {latest
              ? `"${latest.text}"`
              : 'Waiting for the green light — Gemini race radio will call out departures & overtakes.'}
          </p>
        </div>
      </div>

      {/* Expandable commentary history */}
      {items.length > 1 && (
        <div className="pt-1 border-t border-[#24272F]">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-between text-[11px] text-zinc-500 hover:text-zinc-300 cursor-pointer"
          >
            <span>{items.length - 1} earlier callouts</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {expanded && (
            <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {items.slice(1).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#131519] border border-[#24272F] px-2.5 py-2 text-xs flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] font-arcade uppercase text-zinc-500">
                      {item.speaker} · {item.eventType.replace('_', ' ')}
                    </span>
                    <p className="text-zinc-300 mt-0.5 leading-snug">{item.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      playCommentaryAudio({
                        text: item.text,
                        audioBase64: item.audioBase64,
                        audioMimeType: item.audioMimeType,
                        muted: false,
                        immediate: true,
                      })
                    }
                    className="text-zinc-400 hover:text-zinc-100 p-1 shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
