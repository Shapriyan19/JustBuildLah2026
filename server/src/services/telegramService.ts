import { SG_DESTINATIONS } from '../data/singapore.js';
import type { RaceRoom } from '../types.js';
import { raceStore } from './raceStore.js';

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
const APP_BASE_URL = (process.env.APP_BASE_URL?.trim() || 'http://localhost:8080').replace(/\/$/, '');

let cachedBotUsername: string | null = null;

export function isTelegramEnabled(): boolean {
  return Boolean(TELEGRAM_BOT_TOKEN);
}

async function getBotUsername(): Promise<string | null> {
  if (!TELEGRAM_BOT_TOKEN) return null;
  if (cachedBotUsername) return cachedBotUsername;
  try {
    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getMe`);
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; result?: { username?: string } };
      if (data.ok && data.result?.username) {
        cachedBotUsername = data.result.username;
        return cachedBotUsername;
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

async function telegramApi(method: string, payload: Record<string, unknown>): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.warn(`[Telegram] ${method} failed:`, await res.text());
    }
  } catch (err) {
    console.warn(`[Telegram] ${method} error:`, (err as Error).message);
  }
}

export async function notifyTelegramGroup(chatId: number | undefined, text: string): Promise<void> {
  if (!chatId || !TELEGRAM_BOT_TOKEN) return;
  await telegramApi('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
  });
}

export async function notifyRaceFinished(room: RaceRoom): Promise<void> {
  if (!room.telegramChatId || !TELEGRAM_BOT_TOKEN) return;
  const winner = room.players[0];
  const forfeit = room.forfeit;

  const lines = [
    `🏁 <b>${room.title} — Checkered Flag!</b>`,
    winner ? `🥇 Winner: <b>${winner.name}</b> (+${winner.pointsAwarded ?? 100} pts)` : '',
    forfeit
      ? `🧋 Last-Place Forfeit (<b>${forfeit.loserName}</b>): <i>${forfeit.forfeitDetail}</i>`
      : '',
  ].filter(Boolean);

  await notifyTelegramGroup(room.telegramChatId, lines.join('\n'));
}

export interface TelegramUpdate {
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
}

interface TelegramMessage {
  chat: { id: number; type: string };
  from?: { id: number; first_name?: string; username?: string };
  text?: string;
  location?: { latitude: number; longitude: number };
}

/**
 * Processes Telegram Bot Webhook updates:
 * - `/race [destination]` creates a room and replies with a Telegram Mini App Launch button
 * - `location` / `edited_message.location` updates a player's kart live in the background
 */
export async function handleTelegramWebhook(
  update: TelegramUpdate,
  onRoomUpdated: (room: RaceRoom) => void
): Promise<{ handled: boolean; action?: string; roomCode?: string }> {
  const msg = update.edited_message ?? update.message;
  if (!msg) return { handled: false };

  // 1. Background Telegram Native Live Location update
  if (msg.location && msg.from?.id) {
    const found = raceStore.findActiveRoomByTelegramId(msg.from.id);
    if (found) {
      const res = raceStore.updatePlayerLocation(found.room.code, found.player.id, {
        lat: msg.location.latitude,
        lng: msg.location.longitude,
      });
      onRoomUpdated(res.room);
      return { handled: true, action: 'location_update', roomCode: found.room.code };
    }
    return { handled: false, action: 'location_no_active_room' };
  }

  // 2. /race or /start command
  const text = msg.text?.trim() || '';
  if (text.startsWith('/race') || text.startsWith('/start')) {
    const arg = text.replace(/^\/(race|start)(@\w+)?\s*/i, '').trim().toLowerCase();
    const matchedDest =
      SG_DESTINATIONS.find(
        (d) => d.id.includes(arg) || d.name.toLowerCase().includes(arg) || d.area.toLowerCase().includes(arg)
      ) ?? SG_DESTINATIONS[0];

    const room = raceStore.createRoom({
      destinationId: matchedDest.id,
      targetMinutesFromNow: 25,
      telegramChatId: msg.chat.id,
    });

    const launchUrl = `${APP_BASE_URL}/?room=${room.code}`;
    const isPrivateChat = msg.chat.type === 'private';
    const botUsername = isPrivateChat ? null : await getBotUsername();
    const groupButtonUrl = botUsername
      ? `https://t.me/${botUsername}?startapp=${room.code}`
      : launchUrl;

    await telegramApi('sendMessage', {
      chat_id: msg.chat.id,
      text: `🏎️ <b>Meetup GP — Race Created!</b>\n\n🏁 Destination: <b>${room.destination.name}</b>\n🔑 Room Code: <code>${room.code}</code>\n\nTap below to pick your SG kart, or share your Live Location in this chat!`,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            isPrivateChat
              ? {
                  text: `🏁 Join Race (${room.code})`,
                  web_app: { url: launchUrl },
                }
              : {
                  text: `🏁 Join Race (${room.code})`,
                  url: groupButtonUrl,
                },
          ],
        ],
      },
    });

    return { handled: true, action: 'created_room', roomCode: room.code };
  }

  return { handled: false };
}
