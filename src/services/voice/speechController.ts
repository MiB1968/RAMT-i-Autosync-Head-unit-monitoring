import { AppLanguage } from '../../types/ramti';

export class SpeechController {
  private recognition: SpeechRecognition | null = null;
  private isListening = false;

  public static isRecognitionSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      (typeof window.SpeechRecognition !== 'undefined' ||
        typeof window.webkitSpeechRecognition !== 'undefined')
    );
  }

  public static isSynthesisSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public async requestMicPermission(): Promise<{ ok: boolean; error?: string }> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return { ok: true }; // Fall back to SpeechRecognition prompt directly
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      return { ok: false, error: msg };
    }
  }

  public startListening(
    language: AppLanguage,
    callbacks: {
      onStart: () => void;
      onInterim: (text: string) => void;
      onFinal: (text: string) => void;
      onError: (message: string) => void;
      onEnd: () => void;
    },
  ): boolean {
    if (this.isListening) {
      return false; // Prevent duplicate microphone sessions
    }

    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) {
      callbacks.onError(
        'Speech recognition is not supported in this browser. Use the text command input below.',
      );
      return false;
    }

    try {
      this.stopListening();
      const rec = new Ctor();
      rec.lang = language === 'fil-PH' ? 'fil-PH' : 'en-US';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        this.isListening = true;
        callbacks.onStart();
      };

      rec.onresult = (event: SpeechRecognitionEvent) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const transcript = res[0]?.transcript || '';
          if (res.isFinal) {
            finalText += transcript;
          } else {
            interim += transcript;
          }
        }
        if (interim) callbacks.onInterim(interim);
        if (finalText.trim()) callbacks.onFinal(finalText.trim());
      };

      rec.onerror = (ev: SpeechRecognitionErrorEvent) => {
        this.isListening = false;
        let msg = 'Speech recognition error.';
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          msg = 'Microphone access was blocked. Allow microphone permission in browser settings.';
        } else if (ev.error === 'no-speech') {
          msg = 'No speech detected. Tap the orb and speak clearly.';
        } else if (ev.error === 'audio-capture') {
          msg = 'No active microphone hardware detected.';
        } else if (ev.error === 'network') {
          msg = 'Browser speech recognition service requires an active network connection.';
        } else if (ev.error === 'aborted') {
          return;
        }
        callbacks.onError(msg);
      };

      rec.onend = () => {
        this.isListening = false;
        this.recognition = null;
        callbacks.onEnd();
      };

      this.recognition = rec;
      rec.start();
      return true;
    } catch (err) {
      this.isListening = false;
      this.recognition = null;
      callbacks.onError(
        err instanceof Error ? err.message : 'Unable to start speech recognition.',
      );
      return false;
    }
  }

  public stopListening(): void {
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // Ignore abort errors
      }
      this.recognition = null;
    }
    this.isListening = false;
  }

  public speak(
    text: string,
    options: {
      language: AppLanguage;
      rate?: number;
      pitch?: number;
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (err: string) => void;
    },
  ): void {
    if (!SpeechController.isSynthesisSupported()) {
      options.onError?.('Speech synthesis is not supported in this browser.');
      options.onEnd?.();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = options.language === 'fil-PH' ? 'fil-PH' : 'en-US';
      utterance.rate = options.rate ?? 1.0;
      utterance.pitch = options.pitch ?? 1.0;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const targetPrefix = options.language === 'fil-PH' ? 'fil' : 'en';
        const match =
          voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix)) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (match) utterance.voice = match;
      }

      utterance.onstart = () => options.onStart?.();
      utterance.onend = () => options.onEnd?.();
      utterance.onerror = (ev) => {
        options.onError?.(
          ev.error === 'not-allowed'
            ? 'Browser blocked automatic voice playback until you interact with the page.'
            : `Speech output failed (${ev.error}).`,
        );
        options.onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    } catch (err) {
      options.onError?.(err instanceof Error ? err.message : 'Speech output error.');
      options.onEnd?.();
    }
  }

  public stopSpeaking(): void {
    if (SpeechController.isSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
  }

  public dispose(): void {
    this.stopListening();
    this.stopSpeaking();
  }
}
