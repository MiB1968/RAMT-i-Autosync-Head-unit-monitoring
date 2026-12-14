import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-md border border-warn/35 bg-surface/95 px-3 py-2 text-body font-medium text-warn shadow-e2 backdrop-blur-md md:bottom-4"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
      <span className="truncate">
        Offline Mode — Local cockpit active; cloud sync resumes when online.
      </span>
    </div>
  );
};
