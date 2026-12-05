interface QueuedClip {
  text: string;
  audioBase64?: string;
  audioMimeType?: string;
}

let currentAudio: HTMLAudioElement | null = null;
let currentBufferSource: AudioBufferSourceNode | null = null;
let sharedAudioCtx: AudioContext | null = null;
let isPlaying = false;
let watchdogTimer: number | null = null;
const audioQueue: QueuedClip[] = [];

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedAudioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Unlocks Web Audio (with a 1-sample silent buffer for iOS/Telegram WebViews)
 * and wakes SpeechSynthesis inside a user click gesture.
 */
export function unlockAudio(): void {
  const ctx = getSharedAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Ignore
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.resume();
    } catch {
      // Ignore
    }
  }
}

export function playTone(
  freq: number,
  durationMs: number,
  delaySec = 0,
  type: OscillatorType = 'triangle',
  volume = 0.09
): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delaySec;
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationMs / 1000);
  } catch {
    // Ignore
  }
}

export function playDepartureAlertChime(): void {
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
    playTone(freq, 220, idx * 0.1, 'triangle', 0.1);
  });
}

function clearWatchdog(): void {
  if (watchdogTimer !== null) {
    window.clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
}

/**
 * Queues commentary audio so announcements finish cleanly without cutting off or getting stuck.
 */
export function playCommentaryAudio(params: {
  text: string;
  audioBase64?: string;
  audioMimeType?: string;
  muted: boolean;
  immediate?: boolean;
}): void {
  if (params.muted) return;

  if (params.immediate) {
    unlockAudio();
    stopCommentaryAudio();
  }

  if (audioQueue.length >= 2) {
    audioQueue.shift();
  }

  audioQueue.push({
    text: params.text,
    audioBase64: params.audioBase64,
    audioMimeType: params.audioMimeType,
  });

  if (!isPlaying) {
    void playNextInQueue();
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function playNextInQueue(): Promise<void> {
  clearWatchdog();
  const next = audioQueue.shift();
  if (!next) {
    isPlaying = false;
    return;
  }

  isPlaying = true;
  let finished = false;
  const finishAndAdvance = () => {
    if (finished) return;
    finished = true;
    clearWatchdog();
    currentAudio = null;
    currentBufferSource = null;
    void playNextInQueue();
  };

  // Watchdog: never allow a silent WebView/speechSynthesis bug to wedge the queue forever
  watchdogTimer = window.setTimeout(finishAndAdvance, 10_000);

  if (next.audioBase64 && next.audioMimeType) {
    // 1. Primary path: play WAV directly via unlocked Web AudioContext (works reliably on iOS/Android Telegram!)
    const ctx = getSharedAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const rawBuf = base64ToArrayBuffer(next.audioBase64);
        const decoded = await ctx.decodeAudioData(rawBuf.slice(0));
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.connect(ctx.destination);
        currentBufferSource = src;
        src.onended = finishAndAdvance;
        src.start(0);
        return;
      } catch {
        // Fall through to HTMLAudioElement
      }
    }

    // 2. Secondary path: HTMLAudioElement
    try {
      const audio = new Audio(`data:${next.audioMimeType};base64,${next.audioBase64}`);
      currentAudio = audio;
      audio.onended = finishAndAdvance;
      audio.onerror = () => speakWithBrowserTTS(next.text, finishAndAdvance);
      await audio.play();
      return;
    } catch {
      // Fall through to browser TTS
    }
  }

  // 3. Fallback: Browser SpeechSynthesis
  speakWithBrowserTTS(next.text, finishAndAdvance);
}

function speakWithBrowserTTS(text: string, onDone: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onDone();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.05;
    utter.pitch = 1.02;
    utter.volume = 1.0;
    utter.onend = () => onDone();
    utter.onerror = () => onDone();
    window.speechSynthesis.speak(utter);
  } catch {
    onDone();
  }
}

export function stopCommentaryAudio(): void {
  clearWatchdog();
  audioQueue.length = 0;
  isPlaying = false;
  if (currentBufferSource) {
    try {
      currentBufferSource.onended = null;
      currentBufferSource.stop();
    } catch {
      // Ignore
    }
    currentBufferSource = null;
  }
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}
