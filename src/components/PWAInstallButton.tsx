import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Button, Card } from '../ui';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button
        variant="primary"
        size={compact ? 'sm' : 'md'}
        icon={Download}
        onClick={() => void install()}
        fullWidth={compact}
      >
        Install App
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="secondary"
          size={compact ? 'sm' : 'md'}
          icon={Smartphone}
          onClick={() => setShowIOSGuide(true)}
          fullWidth={compact}
        >
          Install on iOS
        </Button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <Card glass className="max-h-[90dvh] w-full max-w-sm overflow-y-auto shadow-e2">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="font-display text-title font-semibold text-ink">
                  Install on iPhone / iPad
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={X}
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                />
              </div>
              <ol className="list-inside list-decimal space-y-2 text-body text-ink-2">
                <li>
                  Tap the <strong className="text-ink">Share</strong> button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-ink">Add to Home Screen</strong>.
                </li>
                <li>
                  Confirm <strong className="text-ink">RAMTi</strong> to launch in full-screen cockpit mode.
                </li>
              </ol>
              <p className="mt-4 rounded-md border border-warn/35 bg-warn-soft p-2.5 text-micro normal-case tracking-normal text-warn">
                Note: iOS Safari WebKit does not support Web Bluetooth. Demo Mode, Session History,
                and Voice Assistant work offline/online on iOS.
              </p>
              <Button
                variant="primary"
                fullWidth
                className="mt-4"
                onClick={() => setShowIOSGuide(false)}
              >
                Got It
              </Button>
            </Card>
          </div>
        )}
      </>
    );
  }

  return null;
};
