import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, LogIn, ShieldCheck, Bluetooth, Mic } from 'lucide-react';
import { RamtiLogo } from './RamtiLogo';
import { PWAInstallButton } from './PWAInstallButton';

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
    <div className="min-h-screen carbon-surface text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle metallic ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-[420px] w-[760px] rounded-full bg-blue-600/12 blur-[120px]"
      />

      {/* Minimal top strip */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-4">
        <RamtiLogo customLogoUrl={customLogoUrl} size="sm" showWordmark />
        <div className="flex items-center gap-3">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onLogin}
            className="px-4 py-2 text-sm font-medium text-slate-200 hover:text-white border border-slate-700/70 rounded-lg hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Login
          </button>
        </div>
      </header>

      {/* Main Hero Instrumentation Showcase */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-8">
        <div className="w-full max-w-4xl mx-auto flex flex-col items-center text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="mb-6"
          >
            <RamtiLogo customLogoUrl={customLogoUrl} size="xl" />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          >
            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight bg-gradient-to-b from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
              RAMTi
            </h1>
            <p className="mt-2 text-sm sm:text-base font-medium tracking-wide text-cyan-300/90">
              Ruben AutoMotive Modern Technology Innovation
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6 max-w-2xl"
          >
            <p className="font-display text-lg sm:text-xl md:text-2xl font-semibold tracking-tight text-slate-100 [text-wrap:balance]">
              SMARTER VEHICLE MONITORING. CONNECTED AUTOMOTIVE INTELLIGENCE.
            </p>
            <p className="mt-3 text-base sm:text-lg text-slate-300">
              Welcome to <span className="font-semibold text-white">RAMTi AUTOSYNC</span>.
            </p>
          </motion.div>

          {/* Primary non-blocking actions */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto"
          >
            <button
              type="button"
              onClick={onGetStarted}
              className="w-full sm:w-auto min-w-[200px] min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-blue-600 px-7 py-3.5 text-sm font-semibold tracking-wide text-white shadow-[0_0_28px_rgba(37,99,235,0.35)] hover:bg-blue-500 active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer"
            >
              <span>GET STARTED</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onLogin}
              className="w-full sm:w-auto min-w-[200px] min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-600/80 bg-[#0F1520]/90 px-7 py-3.5 text-sm font-semibold tracking-wide text-slate-100 hover:border-cyan-400/70 hover:bg-[#151E2E] active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer"
            >
              <LogIn className="h-4 w-4 text-cyan-400" />
              <span>LOGIN</span>
            </button>
          </motion.div>

          {/* Clean architectural capability highlights */}
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-3xl text-left">
            <div className="rounded-xl border border-slate-800 bg-[#0F1520]/85 p-4">
              <div className="flex items-center gap-2 text-cyan-400 mb-1.5">
                <Bluetooth className="h-4 w-4 shrink-0" />
                <span className="text-sm font-semibold text-slate-100">BLE OBD2 Telemetry</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Dedicated BLE ELM327 adapter link with strict ECU PID discovery and data freshness checks.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0F1520]/85 p-4">
              <div className="flex items-center gap-2 text-blue-400 mb-1.5">
                <Mic className="h-4 w-4 shrink-0" />
                <span className="text-sm font-semibold text-slate-100">English &amp; Taglish Voice</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Hands-free cockpit assistant grounded strictly in validated live engine telemetry.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0F1520]/85 p-4">
              <div className="flex items-center gap-2 text-emerald-400 mb-1.5">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span className="text-sm font-semibold text-slate-100">Cloud Sync &amp; Demo Mode</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Firebase-secured vehicle profiles and session logs, plus isolated simulation testing.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto px-6 py-4 border-t border-slate-800/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
        <span>RAMTi · Ruben AutoMotive Modern Technology Innovation</span>
        <span>Installable Automotive PWA · Tablet, Android &amp; Desktop</span>
      </footer>
    </div>
  );
};
