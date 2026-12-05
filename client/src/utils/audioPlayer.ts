interface QueuedClip {
  text: string;
  audioBase64?: string;
  audioMimeType?: string;
}

let currentAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let isPlaying = false;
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

export function unlockAudio(): void {
  const ctx = getSharedAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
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
    // Ignore if audio device is unavailable
  }
}

export function playDepartureAlertChime(): void {
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
    playTone(freq, 220, idx * 0.1, 'triangle', 0.1);
  });
}

/**
 * Queues commentary audio so announcements finish cleanly without cutting off or overlapping.
 * Pass `immediate: true` when the user manually clicks Play on a specific clip.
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
    stopCommentaryAudio();
  }

  // Keep queue short during fast demo races so commentary stays fresh
  if (audioQueue.length >= 2) {
    audioQueue.shift();
  }

  audioQueue.push({
    text: params.text,
    audioBase64: params.audioBase64,
    audioMimeType: params.audioMimeType,
  });

  if (!isPlaying) {
    playNextInQueue();
  }
}

function playNextInQueue(): void {
  const next = audioQueue.shift();
  if (!next) {
    isPlaying = false;
    return;
  }

  isPlaying = true;

  if (next.audioBase64 && next.audioMimeType) {
    try {
      const audio = new Audio(`data:${next.audioMimeType};base64,${next.audioBase64}`);
      currentAudio = audio;
      audio.onended = () => {
        currentAudio = null;
        playNextInQueue();
      };
      audio.onerror = () => {
        currentAudio = null;
        speakWithBrowserTTS(next.text, playNextInQueue);
      };
      void audio.play().catch(() => {
        currentAudio = null;
        speakWithBrowserTTS(next.text, playNextInQueue);
      });
      return;
    } catch {
      // Fall through to browser TTS
    }
  }

  speakWithBrowserTTS(next.text, playNextInQueue);
}

function speakWithBrowserTTS(text: string, onDone: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onDone();
    return;
  }
  try {
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.06;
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
  audioQueue.length = 0;
  isPlaying = false;
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
