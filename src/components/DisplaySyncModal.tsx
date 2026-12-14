import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  LIVE_ROOM_EVENT,
  buildDisplayUrl,
  getLiveRoomId,
} from '../utils/liveSync';
import { useTranslation } from '../utils/i18n';

export default function DisplaySyncModal({
  onClose,
}: {
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [room, setRoom] = useState(getLiveRoomId);
  const [copied, setCopied] = useState(false);

  const displayUrl = buildDisplayUrl(room);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setRoom(detail);
    };
    window.addEventListener(LIVE_ROOM_EVENT, handler);
    return () => window.removeEventListener(LIVE_ROOM_EVENT, handler);
  }, []);

  const copyLink = useCallback(async () => {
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
    window.open(displayUrl, '_blank', 'noopener,noreferrer');
  }, [displayUrl]);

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
              <QRCodeSVG
                value={displayUrl}
                size={220}
                level="M"
                marginSize={2}
                bgColor="#ffffff"
                fgColor="#020617"
              />
            </div>
            <p className="text-center text-[11px] text-slate-500">
              {t('scanHint')}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              {t('roomCode')}
            </span>
            <span className="clock-num text-2xl font-black tracking-[0.25em] text-emerald-200">
              {room}
            </span>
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
                className="rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100"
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
            <li>· {t('p2pHint')}</li>
            <li>· {t('p2pRoomHint')}</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
