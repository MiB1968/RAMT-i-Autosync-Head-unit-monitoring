import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AppLanguage, VoiceMessage, VoiceState } from '../types/ramti';
import { SpeechController } from '../services/voice/speechController';
import {
  Button,
  Card,
  Chip,
  cn,
  Input,
  SectionHeader,
  SegmentedControl,
  StatusPill,
} from '../ui';

interface VoiceAssistantViewProps {
  voiceState: VoiceState;
  voiceError: string | null;
  interimTranscript: string;
  messages: VoiceMessage[];
  language: AppLanguage;
  voiceEnabled: boolean;
  compact?: boolean;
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

const LANGUAGE_OPTIONS = [
  { value: 'en-US' as const, label: 'EN' },
  { value: 'fil-PH' as const, label: 'Taglish' },
];

export const VoiceAssistantView: React.FC<VoiceAssistantViewProps> = ({
  voiceState,
  voiceError,
  interimTranscript,
  messages,
  language,
  voiceEnabled,
  compact = false,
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

  const voicePillTone =
    voiceState === 'LISTENING'
      ? 'accent'
      : voiceState === 'SPEAKING'
        ? 'ok'
        : voiceState === 'PROCESSING'
          ? 'warn'
          : voiceState === 'ERROR'
            ? 'danger'
            : 'neutral';

  return (
    <div className={cn('grid grid-cols-1 items-stretch lg:grid-cols-12', compact ? 'gap-3' : 'gap-4')}>
      {/* Left / Top: Central JARVIS-inspired Voice Orb & Controls */}
      <Card
        glass
        padded={!compact}
        className={cn(
          'flex flex-col items-center justify-between text-center lg:col-span-5',
          compact && 'p-3.5',
        )}
      >
        <div className="flex w-full items-start justify-between gap-2 text-left">
          <div className="min-w-0">
            <h2 className="font-display text-title font-semibold text-ink">
              RAMTi Voice Cockpit
            </h2>
            <p className="mt-0.5 text-body text-ink-2">
              English &amp; Taglish local telemetry assistant
            </p>
          </div>
          <SegmentedControl
            ariaLabel="Voice assistant language"
            options={LANGUAGE_OPTIONS}
            value={language}
            onChange={onChangeLanguage}
          />
        </div>

        {/* Central Animated Voice Orb */}
        <div
          className={cn(
            'relative flex flex-col items-center [@media(max-height:520px)]:my-2',
            compact ? 'my-3' : 'my-6',
          )}
        >
          <button
            type="button"
            onClick={onToggleListening}
            aria-label={voiceState === 'LISTENING' ? 'Stop listening' : 'Start voice command'}
            className={cn(
              'relative flex cursor-pointer items-center justify-center rounded-full border transition-transform duration-150 active:scale-95 [@media(max-height:520px)]:h-24 [@media(max-height:520px)]:w-24',
              compact ? 'h-28 w-28 sm:h-32 sm:w-32' : 'h-36 w-36 sm:h-40 sm:w-40',
              voiceState === 'LISTENING'
                ? 'border-accent bg-accent-soft shadow-[var(--shadow-glow)] ring-4 ring-accent/30'
                : voiceState === 'SPEAKING'
                  ? 'border-ok/60 bg-ok-soft shadow-[var(--shadow-glow)] ring-4 ring-ok/25'
                  : voiceState === 'PROCESSING'
                    ? 'border-warn/60 bg-warn-soft ring-4 ring-warn/25'
                    : voiceState === 'ERROR'
                      ? 'border-danger/60 bg-danger-soft ring-2 ring-danger/40'
                      : 'border-line-strong bg-inset shadow-e1 hover:border-accent-line',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'absolute inset-2 rounded-full border border-accent-line',
                (voiceState === 'LISTENING' || voiceState === 'SPEAKING') && 'animate-ping',
              )}
            />
            <span aria-hidden="true" className="absolute inset-4 rounded-full border border-line" />
            <div className="relative z-10 flex flex-col items-center gap-1.5 text-ink">
              {voiceState === 'LISTENING' ? (
                <Mic className="h-8 w-8 text-accent" />
              ) : voiceState === 'SPEAKING' ? (
                <Volume2 className="h-8 w-8 text-ok" />
              ) : voiceState === 'ERROR' ? (
                <MicOff className="h-8 w-8 text-danger" />
              ) : (
                <Mic className="h-8 w-8 text-ink-2" />
              )}
              <StatusPill label={voiceState} tone={voicePillTone} dot={false} mono />
            </div>
          </button>

          {/* Audio Waveform Visualization */}
          <div className="mt-5 flex h-8 items-center justify-center gap-1.5" aria-hidden="true">
            {[0.35, 0.7, 1, 0.6, 0.9, 0.45, 0.85, 0.55, 0.95, 0.5, 0.75, 0.4].map(
              (amp, idx) => {
                const active = voiceState === 'LISTENING' || voiceState === 'SPEAKING';
                return (
                  <span
                    key={idx}
                    className={cn(
                      'w-1.5 rounded-full transition-all duration-150',
                      voiceState === 'LISTENING'
                        ? 'bg-accent'
                        : voiceState === 'SPEAKING'
                          ? 'bg-ok'
                          : 'bg-line-strong',
                    )}
                    style={{
                      height: active ? `${Math.round(amp * 28 + 6)}px` : '6px',
                      animationDelay: `${idx * 60}ms`,
                    }}
                  />
                );
              },
            )}
          </div>

          <p className="tabular mt-3 text-micro tracking-normal text-ink-2">{orbStateLabel}</p>
          {interimTranscript && (
            <p className="mt-2 text-body italic text-accent">&ldquo;{interimTranscript}&rdquo;</p>
          )}
        </div>

        {/* Voice Controls & Browser Capability Notice */}
        <div className="w-full space-y-3">
          {voiceError && (
            <div className="flex items-start gap-2 rounded-md border border-danger/35 bg-danger-soft p-3 text-left text-body text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{voiceError}</span>
            </div>
          )}

          <div className="flex items-center justify-center gap-2">
            <Button
              variant="primary"
              icon={voiceState === 'LISTENING' ? MicOff : Mic}
              onClick={onToggleListening}
              disabled={!recognitionSupported}
              className="flex-1"
            >
              {voiceState === 'LISTENING'
                ? 'Stop Listening'
                : recognitionSupported
                  ? 'Tap to Speak'
                  : 'Speech Unavailable'}
            </Button>

            <Button
              variant="secondary"
              icon={voiceEnabled ? Volume2 : VolumeX}
              onClick={voiceState === 'SPEAKING' ? onStopSpeaking : onToggleVoiceOutput}
            >
              {voiceState === 'SPEAKING'
                ? 'Mute Now'
                : voiceEnabled
                  ? 'Voice On'
                  : 'Voice Muted'}
            </Button>
          </div>

          <p className="text-micro normal-case tracking-normal text-ink-3 [text-wrap:pretty]">
            {recognitionSupported
              ? 'Browser speech recognition requires active tab focus and microphone permission. Background wake-word listening is not supported in web PWAs.'
              : 'Web Speech Recognition is unavailable in this browser. Use the text command input or quick command chips.'}
            {!synthesisSupported && ' Speech synthesis is unavailable in this browser.'}
          </p>
        </div>
      </Card>

      {/* Right / Bottom: Conversation Area & Quick Commands */}
      <Card
        padded={!compact}
        className={cn(
          'flex flex-col justify-between lg:col-span-7',
          compact ? 'min-h-[320px] p-3.5 lg:min-h-[390px]' : 'min-h-[380px] lg:min-h-[460px]',
        )}
      >
        <div>
          <SectionHeader
            title="Assistant Telemetry Transcript"
            icon={MessageSquare}
            meta="Grounded in live ECU state"
            dense
            className="border-b border-line pb-2.5"
          />

          {/* Quick Command Chips */}
          <div
            className={cn(
              'no-scrollbar flex gap-1.5 overflow-x-auto border-b border-line',
              compact ? 'py-2' : 'py-3 sm:flex-wrap sm:overflow-visible',
            )}
          >
            {SAMPLE_COMMANDS.map((cmd) => (
              <Chip key={cmd} label={cmd} onClick={() => onSubmitTextCommand(cmd)} />
            ))}
          </div>
        </div>

        {/* Message History */}
        <div
          className={cn(
            'flex-1 space-y-2.5 overflow-y-auto py-3',
            compact ? 'max-h-[260px]' : 'max-h-[320px]',
          )}
        >
          {messages.length === 0 ? (
            <div className="py-10 text-center text-body text-ink-3">
              Ask about RPM, coolant temperature, battery voltage, speed, engine load, or available
              sensors in English or Taglish.
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}
              >
                <div
                  className={cn(
                    'max-w-[85%] rounded-md px-3.5 py-2.5 text-body',
                    msg.role === 'user'
                      ? 'bg-accent text-accent-fg shadow-[var(--shadow-glow)]'
                      : msg.role === 'system'
                        ? 'border border-warn/35 bg-warn-soft text-warn'
                        : 'border border-line bg-inset text-ink',
                  )}
                >
                  <p className="leading-relaxed">{msg.text}</p>
                  <span className="tabular mt-1 block text-micro opacity-65">
                    {new Date(msg.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Text Command Fallback Input */}
        <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-line pt-3">
          <Input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder='Type command (e.g., "Ano ang coolant temperature?")'
            aria-label="Type voice command"
            className="flex-1"
          />
          <Button type="submit" variant="primary" icon={Send} aria-label="Send command" />
        </form>
      </Card>
    </div>
  );
};
