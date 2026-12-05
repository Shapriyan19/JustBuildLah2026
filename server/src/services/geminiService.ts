import { GoogleGenAI } from '@google/genai';
import { randomBytes } from 'node:crypto';
import type {
  CommentaryItem,
  CommentaryStyle,
  ExcuseResult,
  ForfeitAssignment,
  RaceRoom,
} from '../types.js';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim() || '';
const TEXT_MODEL = 'gemini-2.5-flash-lite';
const AUDIO_INPUT_MODEL = 'gemini-2.5-flash';
const TTS_MODEL = 'gemini-2.5-flash-preview-tts';

let aiClient: GoogleGenAI | null = null;

function getAI(): GoogleGenAI | null {
  if (!GEMINI_API_KEY) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  }
  return aiClient;
}

export function isGeminiEnabled(): boolean {
  return Boolean(GEMINI_API_KEY);
}

/**
 * Wraps raw 16-bit signed little-endian PCM (24kHz mono) from Gemini TTS into a playable WAV buffer.
 */
export function pcm16ToWavBase64(pcmBase64: string, sampleRate = 24000): string {
  const pcmBuffer = Buffer.from(pcmBase64, 'base64');
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]).toString('base64');
}

async function synthesizeAudio(
  text: string
): Promise<{ audioBase64?: string; audioMimeType?: string }> {
  const ai = getAI();
  if (!ai) return {};

  try {
    const ttsPromise = ai.models.generateContent({
      model: TTS_MODEL,
      contents: [{ parts: [{ text: `Say energetically like a race announcer: ${text}` }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: 'Puck',
            },
          },
        },
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('TTS timeout')), 9000)
    );

    const response = await Promise.race([ttsPromise, timeoutPromise]);

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType || 'audio/pcm';
        if (mime.includes('pcm') || mime.includes('L16')) {
          const wav = pcm16ToWavBase64(part.inlineData.data, 24000);
          console.log(`[Gemini TTS] Synthesized WAV (${Math.round(wav.length / 1024)} KB)`);
          return {
            audioBase64: wav,
            audioMimeType: 'audio/wav',
          };
        }
        return {
          audioBase64: part.inlineData.data,
          audioMimeType: mime,
        };
      }
    }
    console.warn('[Gemini TTS] Response contained no inline audio data');
  } catch (err) {
    console.warn('[Gemini TTS] Falling back to browser speech:', (err as Error).message);
  }
  return {};
}

export async function generateCommentary(params: {
  room: RaceRoom;
  eventType: CommentaryItem['eventType'];
  highlightPlayerName?: string;
  extraContext?: string;
}): Promise<CommentaryItem> {
  const { room, eventType, highlightPlayerName, extraContext } = params;
  const style: CommentaryStyle = room.commentaryStyle;

  const leader = room.players[0];
  const last = room.players[room.players.length - 1];

  let text = buildFallbackCommentary(room, eventType, highlightPlayerName);
  const ai = getAI();

  if (ai) {
    try {
      const styleGuide =
        style === 'singlish'
          ? 'Use energetic, lighthearted Singaporean race-announcer banter (light Singlish like "wah", "chiong", "steady", "alamak", friendly and PG-13).'
          : 'Use high-energy arcade kart racing announcer banter (like Mario Kart / F1 commentary, friendly and PG-13).';

      const prompt = `You are the live announcer for "Meetup GP", a Singapore meetup punctuality race heading to ${room.destination.name} (${room.destination.area}).
${styleGuide}
Keep it strictly ONE punchy sentence (max 16 words) for instant voice playback. No hashtags or emojis.
Event: ${eventType}
Highlighted racer: ${highlightPlayerName ?? leader?.name ?? 'Squad'}
Current 1st place: ${leader ? `${leader.name} (${leader.progressPct}%)` : 'None'}
Current last place: ${last ? `${last.name} (${last.progressPct}%, ${last.statusBadge})` : 'None'}
Extra context: ${extraContext ?? 'None'}`;

      const resp = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: prompt,
        config: {
          maxOutputTokens: 50,
        },
      });

      const generated = resp.text?.trim();
      if (generated) {
        text = generated.replace(/^["']|["']$/g, '');
      }
    } catch (err) {
      console.warn('[Gemini Commentary] Using fallback:', (err as Error).message);
    }
  }

  const audio = await synthesizeAudio(text);

  return {
    id: `cm_${randomBytes(4).toString('hex')}`,
    timestampMs: Date.now(),
    eventType,
    text,
    speaker: style === 'singlish' ? 'Uncle Pit Crew AI' : 'Grand Prix AI',
    ...audio,
  };
}

export async function judgeVoiceExcuse(params: {
  room: RaceRoom;
  playerId: string;
  playerName: string;
  audioBase64?: string;
  audioMimeType?: string;
  textExcuse?: string;
}): Promise<ExcuseResult> {
  const { room, playerId, playerName, audioBase64, audioMimeType, textExcuse } = params;
  const ai = getAI();

  let transcript = textExcuse?.trim() || 'Voice excuse submitted';
  let verdict = `Alamak ${playerName}, that excuse sounds suspicious—faster chiong to ${room.destination.name}!`;
  let mercyGranted = false;
  let rating = 4;

  if (ai) {
    try {
      const instruction = `You are the funny Singaporean Race Steward for "Meetup GP" heading to ${room.destination.name}.
Listen to or read ${playerName}'s lateness excuse.
Respond ONLY in valid JSON with this exact schema:
{
  "transcript": "short transcription or summary of what they said",
  "verdict": "1-2 punchy funny sentences judging the excuse (Singapore-flavored, friendly)",
  "mercyGranted": true or false (grant true only if the excuse sounds genuinely creative or sympathetic, e.g., rain/MRT breakdown/helping someone),
  "rating": integer from 1 to 10
}`;

      const parts: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }> = [
        { text: instruction },
      ];

      if (audioBase64 && audioMimeType) {
        parts.push({
          inlineData: {
            data: audioBase64,
            mimeType: audioMimeType,
          },
        });
      } else {
        parts.push({
          text: `Excuse text from ${playerName}: "${transcript}"`,
        });
      }

      const resp = await ai.models.generateContent({
        model: audioBase64 ? AUDIO_INPUT_MODEL : TEXT_MODEL,
        contents: [{ parts }],
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingBudget: 0 },
        },
      });

      const raw = resp.text?.trim();
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ExcuseResult>;
        if (parsed.transcript) transcript = parsed.transcript;
        if (parsed.verdict) verdict = parsed.verdict;
        if (typeof parsed.mercyGranted === 'boolean') mercyGranted = parsed.mercyGranted;
        if (typeof parsed.rating === 'number') {
          rating = Math.max(1, Math.min(10, Math.round(parsed.rating)));
        }
      }
    } catch (err) {
      console.warn('[Gemini Excuse Judge] Using fallback:', (err as Error).message);
      const lower = transcript.toLowerCase();
      if (lower.includes('mrt') || lower.includes('rain') || lower.includes('bus') || lower.includes('jam')) {
        mercyGranted = true;
        rating = 8;
        verdict = `Classic Singapore transport struggle—${playerName} gets a +6 Mercy Shield, but still better chiong to ${room.destination.name}!`;
      }
    }
  } else {
    const lower = transcript.toLowerCase();
    if (lower.includes('mrt') || lower.includes('rain') || lower.includes('bus') || lower.includes('jam')) {
      mercyGranted = true;
      rating = 8;
      verdict = `Classic Singapore transport struggle—${playerName} gets a +6 Mercy Shield, but still better chiong to ${room.destination.name}!`;
    }
  }

  const audio = await synthesizeAudio(verdict);

  return {
    id: `ex_${randomBytes(4).toString('hex')}`,
    playerId,
    playerName,
    transcript,
    verdict,
    mercyGranted,
    rating,
    timestampMs: Date.now(),
    ...audio,
  };
}

export async function generateForfeit(room: RaceRoom): Promise<ForfeitAssignment> {
  const lastPlayer = room.players[room.players.length - 1];
  const fallbackList = room.destination.sampleForfeits;
  const fallbackDetail =
    fallbackList[Math.floor(Math.random() * fallbackList.length)] ??
    `Buys iced kopi or bubble tea for everyone at ${room.destination.name}`;

  if (!lastPlayer) {
    return {
      loserPlayerId: 'none',
      loserName: 'Nobody',
      forfeitTitle: 'Everyone Punctual!',
      forfeitDetail: 'No forfeits needed today.',
      generatedByAI: false,
    };
  }

  const ai = getAI();
  if (ai) {
    try {
      const prompt = `You are assigning a fun, safe, social forfeit to ${lastPlayer.name} who finished last in a Singapore friend meetup race to ${room.destination.name} (${room.destination.area}, vibe: ${room.destination.vibe}).
Respond ONLY in valid JSON:
{
  "forfeitTitle": "short 3-5 word arcade trophy title (e.g. Kopi Sponsor Trophy)",
  "forfeitDetail": "1 fun, practical, lighthearted Singapore-specific forfeit tailored to ${room.destination.name}"
}`;

      const resp = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      });

      const raw = resp.text?.trim();
      if (raw) {
        const parsed = JSON.parse(raw) as { forfeitTitle?: string; forfeitDetail?: string };
        if (parsed.forfeitTitle && parsed.forfeitDetail) {
          return {
            loserPlayerId: lastPlayer.id,
            loserName: lastPlayer.name,
            forfeitTitle: parsed.forfeitTitle,
            forfeitDetail: parsed.forfeitDetail,
            generatedByAI: true,
          };
        }
      }
    } catch (err) {
      console.warn('[Gemini Forfeit] Using curated SG fallback:', (err as Error).message);
    }
  }

  return {
    loserPlayerId: lastPlayer.id,
    loserName: lastPlayer.name,
    forfeitTitle: 'Last-Place Kopi Sponsor',
    forfeitDetail: fallbackDetail,
    generatedByAI: false,
  };
}

function buildFallbackCommentary(
  room: RaceRoom,
  eventType: CommentaryItem['eventType'],
  highlightPlayerName?: string
): string {
  const dest = room.destination.name;
  const leader = room.players[0]?.name ?? 'The leader';
  const last = room.players[room.players.length - 1]?.name ?? 'the tail-ender';
  const isSinglish = room.commentaryStyle === 'singlish';

  switch (eventType) {
    case 'start':
      return isSinglish
        ? `Lights out and chiong ah! Everyone has their own Leave By time for ${dest}—don't be last or you're buying kopi!`
        : `3, 2, 1, GO! Staggered start timers are active for the Singapore Grand Prix to ${dest}!`;
    case 'departure':
      return isSinglish
        ? `Time to leave, ${highlightPlayerName ?? leader}! Grab your bag and chiong to ${dest} now—your race just started!`
        : `Green light for ${highlightPlayerName ?? leader}! Your personalized start time is here—hit the road to ${dest}!`;
    case 'overtake':
      return isSinglish
        ? `Wah steady! ${highlightPlayerName ?? leader} just overtook into P1 on the way to ${dest}!`
        : `Huge overtake! ${highlightPlayerName ?? leader} surges into first place heading for ${dest}!`;
    case 'late_alert':
      return isSinglish
        ? `Alamak, ${highlightPlayerName ?? last} still dragging feet! Better chiong now or prepare to treat everyone at ${dest}!`
        : `Warning flag! ${highlightPlayerName ?? last} is falling behind schedule and heading straight for the forfeit zone!`;
    case 'final_lap':
      return isSinglish
        ? `Final stretch to ${dest}! ${highlightPlayerName ?? leader} is almost there to chope the table!`
        : `Final lap! ${highlightPlayerName ?? leader} is within sight of the checkered flag at ${dest}!`;
    case 'finish':
      return isSinglish
        ? `Checkered flag at ${dest}! ${leader} takes P1 while ${last} officially wins the last-place forfeit!`
        : `Race complete at ${dest}! ${leader} claims victory and ${last} faces the forfeit wheel!`;
    default:
      return `${highlightPlayerName ?? leader} just made a move toward ${dest}!`;
  }
}
