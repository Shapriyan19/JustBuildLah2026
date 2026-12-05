let currentAudio: HTMLAudioElement | null = null;

/**
 * Plays Gemini-generated audio if available; otherwise uses the browser's Web Speech API
 * so the live arcade commentator always speaks out loud even in offline fallback mode.
 */
export function playCommentaryAudio(params: {
  text: string;
  audioBase64?: string;
  audioMimeType?: string;
  muted: boolean;
}): void {
  if (params.muted) return;

  stopCommentaryAudio();

  if (params.audioBase64 && params.audioMimeType) {
    try {
      const audio = new Audio(`data:${params.audioMimeType};base64,${params.audioBase64}`);
      currentAudio = audio;
      void audio.play().catch(() => {
        speakWithBrowserTTS(params.text);
      });
      return;
    } catch {
      // Fall through to browser TTS
    }
  }

  speakWithBrowserTTS(params.text);
}

function speakWithBrowserTTS(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.08;
    utter.pitch = 1.05;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore if speech synthesis is unavailable
  }
}

export function stopCommentaryAudio(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
