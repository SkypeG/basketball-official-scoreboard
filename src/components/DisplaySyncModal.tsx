import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { INFO_PATH, getWsUrl } from '../utils/liveSync';
import { useTranslation } from '../utils/i18n';

function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]'
  );
}

async function resolveDisplayUrl(): Promise<string> {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('mode', 'display');

  if (isLocalHost(url.hostname)) {
    try {
      const response = await fetch(INFO_PATH, { cache: 'no-store' });
      if (response.ok) {
        const info = (await response.json()) as {
          lanAddress?: string | null;
          port?: number;
        };
        if (info.lanAddress) {
          url.hostname = info.lanAddress;
          if (info.port) url.port = String(info.port);
        }
      }
    } catch {
    }
  }

  return url.toString();
}

function buildLocalDisplayUrl(): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('mode', 'display');
  return url.toString();
}

export default function DisplaySyncModal({
  onClose,
}: {
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [displayUrl, setDisplayUrl] = useState('');
  const [localDisplayUrl] = useState(buildLocalDisplayUrl);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void resolveDisplayUrl().then((url) => {
      if (!cancelled) setDisplayUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const copyLink = useCallback(async () => {
    if (!displayUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(displayUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = displayUrl;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }, [displayUrl]);

  const openDisplay = useCallback(() => {
    window.open(localDisplayUrl, '_blank', 'noopener,noreferrer');
  }, [localDisplayUrl]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="my-6 w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={t('displaySyncTitle')}
      >
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-sm font-bold uppercase tracking-widest text-slate-200">
              {t('displaySyncTitle')}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {t('displaySyncSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[2.25rem] shrink-0 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100"
          >
            {t('close')}
          </button>
        </header>

        <div className="flex flex-col gap-4 p-5">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-5">
            <div className="rounded-2xl bg-white p-3">
              {displayUrl ? (
                <QRCodeSVG
                  value={displayUrl}
                  size={220}
                  level="M"
                  marginSize={2}
                  bgColor="#ffffff"
                  fgColor="#020617"
                />
              ) : (
                <div className="h-[220px] w-[220px] animate-pulse rounded-lg bg-slate-200" />
              )}
            </div>
            <p className="text-center text-[11px] text-slate-500">
              {t('scanHint')}
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {t('displayLink')}
            </span>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                readOnly
                value={displayUrl}
                onFocus={(event) => event.currentTarget.select()}
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 font-mono text-[11px] text-slate-300 outline-none"
              />
              <button
                type="button"
                onClick={copyLink}
                disabled={!displayUrl}
                className="rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {copied ? t('copied') : t('copyLink')}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={openDisplay}
            className="rounded-xl border border-amber-400 bg-amber-400/15 px-4 py-3 text-sm font-bold text-amber-300 transition-colors hover:bg-amber-400/25"
          >
            {t('openDisplay')}
          </button>

          <ul className="flex flex-col gap-1.5 text-[11px] text-slate-500">
            <li>· {t('sameDeviceHint')}</li>
            <li>· {t('lanHint')}</li>
            <li className="truncate font-mono text-[10px] text-slate-600">
              {getWsUrl()}
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
