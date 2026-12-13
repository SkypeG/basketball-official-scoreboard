import { useState } from 'react';
import type { ReactNode } from 'react';
import { formatKey, normalizeKey, useGameStore } from '../store/gameStore';
import type { KeymapAction, TeamSide } from '../store/gameStore';
import { useTranslation } from '../utils/i18n';
import type { TranslationKey } from '../utils/i18n';

const KEYMAP_ROWS: { action: KeymapAction; label: TranslationKey }[] = [
  { action: 'toggleGameClock', label: 'keyToggleGameClock' },
  { action: 'resetShotClock24', label: 'keyReset24' },
  { action: 'resetShotClock14', label: 'keyReset14' },
  { action: 'homeAddScore', label: 'keyHomeScore' },
  { action: 'awayAddScore', label: 'keyAwayScore' },
  { action: 'nextPeriod', label: 'keyNextPeriod' },
];

function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
      {children}
    </span>
  );
}

function KeyCaptureInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (key: string) => void;
}) {
  const { t } = useTranslation();
  const [listening, setListening] = useState(false);

  return (
    <button
      type="button"
      data-key-capture
      onClick={() => setListening(true)}
      onKeyDown={(event) => {
        if (!listening) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') {
          setListening(false);
          return;
        }
        if (event.key === 'Tab') {
          setListening(false);
          return;
        }
        if (event.key.length !== 1) return;
        onChange(normalizeKey(event.key));
        setListening(false);
      }}
      onBlur={() => setListening(false)}
      className={`min-w-[5.5rem] rounded-lg border px-3 py-1.5 text-center text-xs font-bold uppercase tracking-wider transition-colors ${
        listening
          ? 'border-amber-400 bg-amber-400/15 text-amber-300'
          : 'border-slate-700 bg-slate-950/60 text-slate-200 hover:border-slate-600'
      }`}
    >
      {listening ? t('pressKey') : formatKey(value)}
    </button>
  );
}

export default function SettingsModal({
  onClose,
}: {
  onClose: () => void;
}) {
  const { t } = useTranslation();

  const teamNames = useGameStore((state) => state.teamNames);
  const teamColors = useGameStore((state) => state.teamColors);
  const regulationQuarters = useGameStore((state) => state.regulationQuarters);
  const quarterMinutes = useGameStore((state) => state.quarterMinutes);
  const overtimeMinutes = useGameStore((state) => state.overtimeMinutes);
  const foulBonusLimit = useGameStore((state) => state.foulBonusLimit);
  const keymap = useGameStore((state) => state.keymap);

  const setTeamName = useGameStore((state) => state.setTeamName);
  const setTeamColor = useGameStore((state) => state.setTeamColor);
  const setRegulationQuarters = useGameStore((state) => state.setRegulationQuarters);
  const setQuarterMinutes = useGameStore((state) => state.setQuarterMinutes);
  const setOvertimeMinutes = useGameStore((state) => state.setOvertimeMinutes);
  const setFoulBonusLimit = useGameStore((state) => state.setFoulBonusLimit);
  const setKeybinding = useGameStore((state) => state.setKeybinding);
  const resetKeybindings = useGameStore((state) => state.resetKeybindings);

  const updateNumber = (value: string, fallback: number, apply: (n: number) => void) => {
    const next = Number(value);
    if (Number.isNaN(next)) return;
    apply(next || fallback);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="my-6 w-full max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={t('settingsTitle')}
      >
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-sm font-bold uppercase tracking-widest text-slate-200">
              {t('settingsTitle')}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {t('settingsSubtitle')}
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
          <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              {t('teamNames')}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['home', 'away'] as TeamSide[]).map((side) => (
                <label key={side} className="flex flex-col gap-1">
                  <FieldLabel>{side === 'home' ? t('teamHome') : t('teamAway')}</FieldLabel>
                  <input
                    type="text"
                    value={teamNames[side]}
                    maxLength={24}
                    onChange={(event) => setTeamName(side, event.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-100 outline-none focus:border-amber-400"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              {t('jerseyColors')}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['home', 'away'] as TeamSide[]).map((side) => (
                <label
                  key={side}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                    <span
                      className="h-4 w-4 rounded-full border border-white/20"
                      style={{ backgroundColor: teamColors[side] }}
                    />
                    {side === 'home' ? t('teamHome') : t('teamAway')}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[11px] uppercase text-slate-500">
                      {teamColors[side]}
                    </span>
                    <input
                      type="color"
                      value={teamColors[side]}
                      onChange={(event) => setTeamColor(side, event.target.value)}
                      className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-slate-900"
                    />
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <FieldLabel>{t('quarterCount')}</FieldLabel>
              <select
                value={regulationQuarters}
                onChange={(event) =>
                  setRegulationQuarters(Number(event.target.value))
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-100 outline-none focus:border-amber-400"
              >
                <option value={2}>{t('quartersOption', { count: 2 })}</option>
                <option value={4}>{t('quartersOption', { count: 4 })}</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <FieldLabel>{t('quarterMinutes')}</FieldLabel>
              <input
                type="number"
                min={1}
                value={quarterMinutes}
                onChange={(event) =>
                  updateNumber(event.target.value, quarterMinutes, setQuarterMinutes)
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-100 outline-none focus:border-amber-400"
              />
            </label>

            <label className="flex flex-col gap-1">
              <FieldLabel>{t('overtimeMinutes')}</FieldLabel>
              <input
                type="number"
                min={1}
                value={overtimeMinutes}
                onChange={(event) =>
                  updateNumber(event.target.value, overtimeMinutes, setOvertimeMinutes)
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-100 outline-none focus:border-amber-400"
              />
            </label>

            <label className="flex flex-col gap-1">
              <FieldLabel>{t('foulBonusLimit')}</FieldLabel>
              <input
                type="number"
                min={1}
                value={foulBonusLimit}
                onChange={(event) =>
                  updateNumber(event.target.value, foulBonusLimit, setFoulBonusLimit)
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-100 outline-none focus:border-amber-400"
              />
            </label>
          </section>

          <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                {t('keymap')}
              </h3>
              <button
                type="button"
                onClick={resetKeybindings}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100"
              >
                {t('resetKeybindings')}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">{t('keymapHint')}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {KEYMAP_ROWS.map((row) => (
                <div
                  key={row.action}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2"
                >
                  <span className="text-xs text-slate-300">{t(row.label)}</span>
                  <KeyCaptureInput
                    value={keymap[row.action]}
                    onChange={(key) => setKeybinding(row.action, key)}
                  />
                </div>
              ))}
            </div>
          </section>

          <p className="text-center text-[11px] text-slate-600">
            {t('appTitle')} · {t('milestone')}
          </p>
        </div>
      </div>
    </div>
  );
}
