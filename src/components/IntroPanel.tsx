import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Bluetooth, LogIn, Mic, ShieldCheck } from 'lucide-react';
import { Button, Card } from '../ui';
import { PWAInstallButton } from './PWAInstallButton';
import { RamtiLogo } from './RamtiLogo';

interface IntroPanelProps {
  customLogoUrl: string | null;
  onGetStarted: () => void;
  onLogin: () => void;
}

export const IntroPanel: React.FC<IntroPanelProps> = ({
  customLogoUrl,
  onGetStarted,
  onLogin,
}) => {
  return (
    <div className="app-bg app-weave relative flex min-h-dvh flex-col justify-between overflow-x-hidden text-ink">
      {/* Top strip */}
      <header className="relative z-10 mx-auto flex w-full max-w-[1240px] items-center justify-between gap-4 border-b border-line px-4 py-3 [@media(max-height:520px)]:py-2">
        <RamtiLogo customLogoUrl={customLogoUrl} size="sm" showWordmark />
        <div className="flex shrink-0 items-center gap-2">
          <PWAInstallButton compact />
          <Button variant="secondary" size="sm" icon={LogIn} onClick={onLogin}>
            Login
          </Button>
        </div>
      </header>

      {/* Hero instrumentation showcase — adapts cleanly between portrait stack & wide landscape */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-1 items-center px-4 py-6 [@media(max-height:520px)]:py-3">
        <div className="grid w-full grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left / Top Hero Identity */}
          <div className="flex flex-col items-center text-center lg:col-span-7 lg:items-start lg:text-left">
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="mb-4 [@media(max-height:520px)]:mb-2"
            >
              <RamtiLogo
                customLogoUrl={customLogoUrl}
                size="xl"
                className="[@media(max-height:520px)]:scale-75"
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            >
              <h1 className="font-display text-[2.25rem] font-bold leading-none tracking-tight text-ink sm:text-[3rem] [@media(max-height:520px)]:text-[2rem]">
                RAMTi
              </h1>
              <p className="micro mt-2 text-accent">
                Ruben AutoMotive Modern Technology Innovation
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="mt-4 max-w-2xl [@media(max-height:520px)]:mt-2"
            >
              <p className="font-display text-title font-semibold tracking-tight text-ink [text-wrap:balance] sm:text-[1.25rem]">
                SMARTER VEHICLE MONITORING. CONNECTED AUTOMOTIVE INTELLIGENCE.
              </p>
              <p className="mt-2 text-body text-ink-2">
                Welcome to <span className="font-semibold text-ink">RAMTi AUTOSYNC</span>.
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row [@media(max-height:520px)]:mt-4"
            >
              <Button
                variant="primary"
                trailingIcon={ArrowRight}
                onClick={onGetStarted}
                className="w-full min-w-[180px] sm:w-auto"
              >
                GET STARTED
              </Button>
              <Button
                variant="secondary"
                icon={LogIn}
                onClick={onLogin}
                className="w-full min-w-[160px] sm:w-auto"
              >
                LOGIN
              </Button>
            </motion.div>
          </div>

          {/* Right / Bottom Architecture Highlights */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
            <Card glass className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-accent-line bg-accent-soft text-accent">
                <Bluetooth className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-body font-semibold text-ink">
                  BLE OBD2 Telemetry
                </div>
                <p className="mt-0.5 text-body text-ink-2 [text-wrap:pretty]">
                  Dedicated BLE ELM327 adapter link with ECU PID bitmask discovery and stale-data checks.
                </p>
              </div>
            </Card>

            <Card glass className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-accent-line bg-accent-soft text-accent">
                <Mic className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-body font-semibold text-ink">
                  English &amp; Taglish Voice
                </div>
                <p className="mt-0.5 text-body text-ink-2 [text-wrap:pretty]">
                  Hands-free cockpit assistant grounded strictly in validated live engine telemetry.
                </p>
              </div>
            </Card>

            <Card glass className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-ok/35 bg-ok-soft text-ok">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-body font-semibold text-ink">
                  Cloud Sync &amp; Demo Mode
                </div>
                <p className="mt-0.5 text-body text-ink-2 [text-wrap:pretty]">
                  Firebase-secured vehicle profiles and session logs, plus isolated simulation testing.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-col items-center justify-between gap-2 border-t border-line px-4 py-3 text-micro normal-case tracking-normal text-ink-3 sm:flex-row">
        <span>RAMTi · Ruben AutoMotive Modern Technology Innovation</span>
        <span>Installable Automotive PWA · Tablet, Android &amp; Desktop</span>
      </footer>
    </div>
  );
};
