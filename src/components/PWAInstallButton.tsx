import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide only when already running as an installed standalone PWA
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  const buttonClass = fullWidth
    ? 'w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl bg-[#11151C] hover:bg-[#1B222D] border border-white/10 hover:border-[#D4A359]/45 text-xs font-medium text-[#EDEAE2] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]'
    : compact
      ? 'min-h-[38px] sm:min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg border border-[#D4A359]/35 bg-[#1B222C] hover:bg-[#242D3B] text-[#EDEAE2] px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]'
      : 'min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg border border-[#D4A359]/35 bg-[#1B222C] hover:bg-[#242D3B] text-[#EDEAE2] px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install Maia-3 Chess app"
        className={buttonClass}
      >
        <Download className="w-3.5 h-3.5 text-[#D4A359] shrink-0" />
        <span>{fullWidth ? 'Install App (PWA)' : 'Install'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07090C]/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl bg-[#151A22] ring-1 ring-white/10 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Close instructions"
              className="absolute top-3.5 right-3.5 w-9 h-9 flex items-center justify-center rounded-lg text-[#9AA3B2] hover:text-[#EDEAE2] hover:bg-white/5"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-semibold text-[#EDEAE2] pr-8">
              Install Maia-3 Chess
            </h3>
            {isIOS ? (
              <p className="mt-3 text-sm text-[#B7BFC9] leading-relaxed">
                1. Tap the <strong className="text-[#EDEAE2]">Share</strong> button in Safari.
                <br />
                2. Select <strong className="text-[#EDEAE2]">Add to Home Screen</strong>.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5 text-sm text-[#B7BFC9] leading-relaxed">
                <p>
                  <strong className="text-[#EDEAE2]">Android (Chrome):</strong> Tap the{' '}
                  <strong className="text-[#EDEAE2]">⋮ menu</strong> and choose{' '}
                  <strong className="text-[#EDEAE2]">Install app</strong> or{' '}
                  <strong className="text-[#EDEAE2]">Add to Home screen</strong>.
                </p>
                <p>
                  <strong className="text-[#EDEAE2]">Desktop (Chrome / Edge):</strong> Click the
                  install icon in the browser address bar.
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[42px] rounded-xl bg-[#D4A359] hover:bg-[#DFB26C] text-[#0E1116] text-xs font-semibold transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
