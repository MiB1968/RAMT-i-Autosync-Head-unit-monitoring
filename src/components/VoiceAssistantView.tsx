import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { AppLanguage, VoiceMessage, VoiceState } from '../types/ramti';
import { SpeechController } from '../services/voice/speechController';

interface VoiceAssistantViewProps {
  voiceState: VoiceState;
  voiceError: string | null;
  interimTranscript: string;
  messages: VoiceMessage[];
  language: AppLanguage;
  voiceEnabled: boolean;
  onToggleListening: () => void;
  onStopSpeaking: () => void;
  onSubmitTextCommand: (text: string) => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleVoiceOutput: () => void;
}

const SAMPLE_COMMANDS = [
  'Start monitoring',
  'Show RPM',
  'Ano ang coolant temperature?',
  'Check battery voltage',
  'Show available sensors',
  'What is the vehicle speed?',
  'Show engine load',
  'Pause monitoring',
  'Resume monitoring',
  'Disconnect vehicle',
];

export const VoiceAssistantView: React.FC<VoiceAssistantViewProps> = ({
  voiceState,
  voiceError,
  interimTranscript,
  messages,
  language,
  voiceEnabled,
  onToggleListening,
  onStopSpeaking,
  onSubmitTextCommand,
  onChangeLanguage,
  onToggleVoiceOutput,
}) => {
  const [inputText, setInputText] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionSupported = SpeechController.isRecognitionSupported();
  const synthesisSupported = SpeechController.isSynthesisSupported();

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    onSubmitTextCommand(inputText.trim());
    setInputText('');
  };

  const orbStateLabel =
    voiceState === 'LISTENING'
      ? 'LISTENING — Speak command'
      : voiceState === 'PROCESSING'
        ? 'PROCESSING — Reading ECU telemetry'
        : voiceState === 'SPEAKING'
          ? 'SPEAKING — Voice telemetry active'
          : voiceState === 'ERROR'
            ? 'ERROR — Check audio permissions'
            : 'IDLE — Tap orb or type command';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Central JARVIS-inspired Voice Orb & Controls */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-6 flex flex-col items-center justify-between text-center">
        <div className="w-full flex items-center justify-between gap-2">
          <div className="text-left">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              RAMTi Voice Cockpit
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              English &amp; Taglish local telemetry assistant
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#080C14] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onChangeLanguage('en-US')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                language === 'en-US'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('fil-PH')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                language === 'fil-PH'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Taglish
            </button>
          </div>
        </div>

        {/* Central Animated Voice Orb */}
        <div className="my-8 relative flex flex-col items-center">
          <button
            type="button"
            onClick={onToggleListening}
            aria-label={voiceState === 'LISTENING' ? 'Stop listening' : 'Start voice command'}
            className={`relative h-40 w-40 rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
              voiceState === 'LISTENING'
                ? 'bg-gradient-to-br from-cyan-500/30 to-blue-600/40 ring-4 ring-cyan-400/60 shadow-[0_0_50px_rgba(6,182,212,0.45)]'
                : voiceState === 'SPEAKING'
                  ? 'bg-gradient-to-br from-blue-500/30 to-indigo-600/40 ring-4 ring-blue-400/50 shadow-[0_0_45px_rgba(37,99,235,0.4)]'
                  : voiceState === 'PROCESSING'
                    ? 'bg-gradient-to-br from-amber-500/25 to-blue-600/30 ring-4 ring-amber-400/40'
                    : voiceState === 'ERROR'
                      ? 'bg-red-950/40 ring-2 ring-red-500/60'
                      : 'bg-[#080C14] border-2 border-slate-700 hover:border-cyan-400/70 shadow-[0_0_30px_rgba(37,99,235,0.18)]'
            }`}
          >
            {/* Outer Orbital Rings */}
            <span
              aria-hidden="true"
              className={`absolute inset-2 rounded-full border border-cyan-400/40 ${
                voiceState === 'LISTENING' || voiceState === 'SPEAKING' ? 'animate-ping' : ''
              }`}
            />
            <span
              aria-hidden="true"
              className="absolute inset-4 rounded-full border border-blue-500/50"
            />
            <div className="relative z-10 flex flex-col items-center gap-1.5 text-white">
              {voiceState === 'LISTENING' ? (
                <Mic className="h-9 w-9 text-cyan-300" />
              ) : voiceState === 'SPEAKING' ? (
                <Volume2 className="h-9 w-9 text-blue-300" />
              ) : voiceState === 'ERROR' ? (
                <MicOff className="h-9 w-9 text-red-400" />
              ) : (
                <Mic className="h-9 w-9 text-slate-200" />
              )}
              <span className="text-[11px] font-mono-tabular font-semibold tracking-wider text-cyan-200">
                {voiceState}
              </span>
            </div>
          </button>

          {/* Audio Waveform Visualization */}
          <div className="mt-6 flex items-center justify-center gap-1.5 h-8" aria-hidden="true">
            {[0.35, 0.7, 1, 0.6, 0.9, 0.45, 0.85, 0.55, 0.95, 0.5, 0.75, 0.4].map(
              (amp, idx) => {
                const active = voiceState === 'LISTENING' || voiceState === 'SPEAKING';
                return (
                  <span
                    key={idx}
                    className={`w-1.5 rounded-full transition-all duration-150 ${
                      voiceState === 'LISTENING'
                        ? 'bg-cyan-400'
                        : voiceState === 'SPEAKING'
                          ? 'bg-blue-500'
                          : 'bg-slate-600/50'
                    }`}
                    style={{
                      height: active ? `${Math.round(amp * 28 + 6)}px` : '6px',
                      animationDelay: `${idx * 60}ms`,
                    }}
                  />
                );
              },
            )}
          </div>

          <p className="mt-3 text-xs font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
            {orbStateLabel}
          </p>
          {interimTranscript && (
            <p className="mt-2 text-xs italic text-cyan-400">&ldquo;{interimTranscript}&rdquo;</p>
          )}
        </div>

        {/* Voice Controls & Browser Capability Notice */}
        <div className="w-full space-y-3">
          {voiceError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-left text-xs text-red-200">
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span>{voiceError}</span>
            </div>
          )}

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onToggleListening}
              disabled={!recognitionSupported}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {voiceState === 'LISTENING' ? (
                <>
                  <MicOff className="h-4 w-4" />
                  <span>Stop Listening</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span>{recognitionSupported ? 'Tap to Speak' : 'Speech Unavailable'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={voiceState === 'SPEAKING' ? onStopSpeaking : onToggleVoiceOutput}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {voiceEnabled ? <Volume2 className="h-4 w-4 text-cyan-400" /> : <VolumeX className="h-4 w-4" />}
              <span>{voiceState === 'SPEAKING' ? 'Mute Now' : voiceEnabled ? 'Voice On' : 'Voice Muted'}</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {recognitionSupported
              ? 'Browser speech recognition requires active tab focus and microphone permission. Background wake-word listening is not supported in web PWAs.'
              : 'Web Speech Recognition is unavailable in this browser. Use the text command input or quick command buttons.'}
            {!synthesisSupported && ' Speech synthesis is unavailable in this browser.'}
          </p>
        </div>
      </div>

      {/* Right: Conversation Area & Quick Commands */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520]/95 p-5 flex flex-col justify-between min-h-[460px]">
        <div>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <MessageSquare className="h-4 w-4 text-cyan-400" />
              <span>Assistant Telemetry Transcript</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-slate-400">
              Grounded in live ECU state
            </span>
          </div>

          {/* Quick Command Chips */}
          <div className="py-3 flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800/70">
            {SAMPLE_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => onSubmitTextCommand(cmd)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] text-xs text-slate-700 dark:text-slate-300 hover:border-blue-500/70 hover:text-blue-600 dark:hover:text-cyan-300 transition-colors cursor-pointer"
              >
                {cmd}
              </button>
            ))}
          </div>
        </div>

        {/* Message History */}
        <div className="flex-1 overflow-y-auto py-4 space-y-3 max-h-[340px]">
          {messages.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-500">
              Ask about RPM, coolant temperature, battery voltage, speed, engine load, or available sensors in English or Taglish.
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : msg.role === 'system'
                        ? 'border border-amber-500/30 bg-amber-950/30 text-amber-200 text-xs'
                        : 'border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#080C14] text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <p className="leading-relaxed">{msg.text}</p>
                  <span className="block mt-1 text-[10px] opacity-60 font-mono-tabular">
                    {new Date(msg.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Text Command Fallback Input */}
        <form onSubmit={handleSend} className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder='Type command (e.g., "Ano ang coolant temperature?")'
            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C14] px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 text-white hover:bg-blue-500 transition-colors cursor-pointer"
            aria-label="Send command"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
