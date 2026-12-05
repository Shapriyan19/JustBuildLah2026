import assert from 'node:assert/strict';
import test from 'node:test';
import { generateCommentary, generateForfeit, judgeVoiceExcuse, pcm16ToWavBase64 } from './geminiService.js';
import { RaceStore } from './raceStore.js';
import { handleTelegramWebhook } from './telegramService.js';

test('pcm16ToWavBase64 produces valid RIFF/WAVE header', () => {
  const samplePcm = Buffer.alloc(64, 0).toString('base64');
  const wavBase64 = pcm16ToWavBase64(samplePcm, 24000);
  const wavBuf = Buffer.from(wavBase64, 'base64');
  assert.equal(wavBuf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wavBuf.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(wavBuf.length, 44 + 64);
});

test('Gemini service generates commentary, excuse verdict, and forfeit cleanly', async () => {
  const store = new RaceStore();
  const room = store.createRoom({ destinationId: 'mbs' });
  const { player } = store.joinRoom(room.code, {
    name: 'Chloe',
    kart: 'kopi',
    neighborhoodId: 'bedok',
  });

  const comment = await generateCommentary({ room, eventType: 'start' });
  assert.ok(comment.text.length > 10);

  const excuse = await judgeVoiceExcuse({
    room,
    playerId: player.id,
    playerName: player.name,
    textExcuse: 'Stuck in heavy rain waiting for MRT at Bedok!',
  });
  assert.ok(excuse.verdict.length > 10);
  assert.ok(excuse.rating >= 1 && excuse.rating <= 10);

  const forfeit = await generateForfeit(room);
  assert.equal(forfeit.loserName, 'Chloe');
  assert.ok(forfeit.forfeitDetail.length > 5);
});

test('Telegram webhook /race command creates a room cleanly', async () => {
  const result = await handleTelegramWebhook(
    {
      message: {
        chat: { id: 999001, type: 'group' },
        from: { id: 12345, first_name: 'Priyan' },
        text: '/race bugis',
      },
    },
    () => {}
  );
  assert.equal(result.handled, true);
  assert.equal(result.action, 'created_room');
  assert.ok(result.roomCode && result.roomCode.length === 5);
});
