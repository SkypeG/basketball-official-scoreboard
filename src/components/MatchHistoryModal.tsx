import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { periodLabel, useGameStore } from '../store/gameStore';
import { useTranslation } from '../utils/i18n';
import { describeEvent, formatEventClock } from '../utils/playByPlay';
import {
  createMatchId,
  deleteMatch,
  downloadJson,
  listMatches,
  saveMatch,
  slugify,
} from '../utils/matchStorage';
import type { MatchRecord } from '../utils/matchStorage';

function ActionButton({
  children,
  onClick,
  tone = 'default',
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: 'default' | 'primary';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
        tone === 'primary'
          ? 'border-amber-400 bg-amber-400/15 text-amber-300 hover:border-amber-300'
          : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600 hover:text-slate-100'
      }`}
    >
      {children}
    </button>
  );
}

export default function MatchHistoryModal({
  onClose,
}: {
  onClose: () => void;
}) {
  const { t, language } = useTranslation();

  const teamNames = useGameStore((state) => state.teamNames);
  const teamColors = useGameStore((state) => state.teamColors);
  const home = useGameStore((state) => state.home);
  const away = useGameStore((state) => state.away);
  const period = useGameStore((state) => state.period);
  const regulationQuarters = useGameStore((state) => state.regulationQuarters);
  const quarterMinutes = useGameStore((state) => state.quarterMinutes);
  const overtimeMinutes = useGameStore((state) => state.overtimeMinutes);
  const foulBonusLimit = useGameStore((state) => state.foulBonusLimit);
  const events = useGameStore((state) => state.events);

  const [records, setRecords] = useState<MatchRecord[]>(() => listMatches());
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const currentRecord = useMemo<MatchRecord>(
    () => ({
      id: 'current',
      savedAt: new Date().toISOString(),
      teamNames,
      teamColors,
      home,
      away,
      period,
      regulationQuarters,
      quarterMinutes,
      overtimeMinutes,
      foulBonusLimit,
      events,
    }),
    [
      teamNames,
      teamColors,
      home,
      away,
      period,
      regulationQuarters,
      quarterMinutes,
      overtimeMinutes,
      foulBonusLimit,
      events,
    ],
  );

  const report =
    (previewId && records.find((record) => record.id === previewId)) ||
    currentRecord;

  const periodScores = useMemo(() => {
    const map = new Map<number, { home: number; away: number }>();
    report.events.forEach((event) => {
      if (event.type !== 'score' || !event.team) return;
      const row = map.get(event.period) ?? { home: 0, away: 0 };
      row[event.team] += event.points ?? 0;
      map.set(event.period, row);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [report]);

  const formatTimestamp = (iso: string) =>
    new Date(iso).toLocaleString(language === 'id' ? 'id-ID' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const handleSave = () => {
    const record: MatchRecord = {
      ...currentRecord,
      id: createMatchId(),
      savedAt: new Date().toISOString(),
    };
    setRecords(saveMatch(record));
    setPreviewId(record.id);
    setNotice(t('matchSaved'));
  };

  const handleExport = () => {
    const filename = `${slugify(report.teamNames.home)}-vs-${slugify(
      report.teamNames.away,
    )}-${report.home.score}-${report.away.score}.json`;
    downloadJson(report, filename);
  };

  const handleDelete = (id: string) => {
    setRecords(deleteMatch(id));
    if (previewId === id) setPreviewId(null);
  };

  return (
    <div
      className="print-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="print-modal my-6 w-full max-w-5xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={t('historyTitle')}
      >
        <header className="no-print flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-sm font-bold uppercase tracking-widest text-slate-200">
              {t('historyTitle')}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {t('historySubtitle')}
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
          <div className="no-print flex flex-wrap items-center gap-2">
            <ActionButton tone="primary" onClick={handleSave}>
              {t('saveToHistory')}
            </ActionButton>
            <ActionButton onClick={handleExport}>{t('exportJson')}</ActionButton>
            <ActionButton onClick={() => window.print()}>
              {t('printReport')}
            </ActionButton>
            {previewId ? (
              <ActionButton onClick={() => setPreviewId(null)}>
                {t('showCurrentMatch')}
              </ActionButton>
            ) : null}
            <span className="rounded-full bg-slate-800 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {previewId ? t('savedMatches') : t('currentMatch')}
            </span>
          </div>

          {notice ? (
            <p className="no-print rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {notice}
            </p>
          ) : null}

          <p className="no-print text-[11px] text-slate-500">{t('printHint')}</p>

          <section className="print-report rounded-xl border border-slate-800 bg-slate-950/40 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-700 pb-3">
              <div>
                <h2 className="text-lg font-bold uppercase tracking-widest text-slate-100">
                  {t('reportTitle')}
                </h2>
                <p className="text-[11px] text-slate-400">{t('reportSubtitle')}</p>
              </div>
              <div className="text-right text-[11px] text-slate-400">
                <div>{t('generatedAt', { time: formatTimestamp(report.savedAt) })}</div>
                <div>
                  {periodLabel(report.period, report.regulationQuarters)} ·{' '}
                  {t('eventsCount', { count: report.events.length })}
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-700 p-3">
                <div className="text-center text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                  {t('finalScore')}
                </div>
                <div className="mt-2 flex items-center justify-center gap-4">
                  <div className="flex-1 text-right">
                    <div
                      className="truncate text-sm font-bold"
                      style={{ color: report.teamColors.home }}
                    >
                      {report.teamNames.home || '—'}
                    </div>
                    <div className="clock-num text-4xl font-bold text-slate-100">
                      {report.home.score}
                    </div>
                  </div>
                  <span className="text-2xl text-slate-500">:</span>
                  <div className="flex-1 text-left">
                    <div
                      className="truncate text-sm font-bold"
                      style={{ color: report.teamColors.away }}
                    >
                      {report.teamNames.away || '—'}
                    </div>
                    <div className="clock-num text-4xl font-bold text-slate-100">
                      {report.away.score}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-700 p-3">
                <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                  {t('teamStats')}
                </div>
                <table className="mt-2 w-full text-xs">
                  <thead>
                    <tr className="text-slate-400">
                      <th className="py-1 text-left font-semibold"> </th>
                      <th className="py-1 text-center font-semibold">
                        {report.teamNames.home || '—'}
                      </th>
                      <th className="py-1 text-center font-semibold">
                        {report.teamNames.away || '—'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-1 text-slate-400">{t('scoreLabel')}</td>
                      <td className="py-1 text-center font-bold text-slate-100">
                        {report.home.score}
                      </td>
                      <td className="py-1 text-center font-bold text-slate-100">
                        {report.away.score}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-400">{t('foulsLabel')}</td>
                      <td className="py-1 text-center text-slate-200">
                        {report.home.fouls}
                      </td>
                      <td className="py-1 text-center text-slate-200">
                        {report.away.fouls}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-400">{t('timeoutsLabel')}</td>
                      <td className="py-1 text-center text-slate-200">
                        {report.home.timeouts}
                      </td>
                      <td className="py-1 text-center text-slate-200">
                        {report.away.timeouts}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {periodScores.length > 0 ? (
              <div className="mt-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                  {t('periodScores')}
                </h3>
                <table className="mt-2 w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400">
                      <th className="py-1 pr-2 font-semibold">{t('quarter')}</th>
                      <th className="py-1 pr-2 text-center font-semibold">
                        {report.teamNames.home || '—'}
                      </th>
                      <th className="py-1 text-center font-semibold">
                        {report.teamNames.away || '—'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {periodScores.map(([periodNumber, row]) => (
                      <tr key={periodNumber}>
                        <td className="py-1 pr-2 text-slate-400">
                          {periodLabel(periodNumber, report.regulationQuarters)}
                        </td>
                        <td className="py-1 pr-2 text-center text-slate-200">
                          {row.home}
                        </td>
                        <td className="py-1 text-center text-slate-200">
                          {row.away}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="mt-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                {t('playByPlay')}
              </h3>
              {report.events.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">{t('eventLogEmpty')}</p>
              ) : (
                <table className="mt-2 w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400">
                      <th className="py-1 pr-2 font-semibold">#</th>
                      <th className="py-1 pr-2 font-semibold">{t('quarter')}</th>
                      <th className="py-1 pr-2 font-semibold">{t('gameClock')}</th>
                      <th className="py-1 font-semibold">{t('playByPlay')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.events.map((event, index) => (
                      <tr key={event.id}>
                        <td className="py-1 pr-2 text-slate-500">{index + 1}</td>
                        <td className="py-1 pr-2 text-slate-300">
                          {periodLabel(event.period, report.regulationQuarters)}
                        </td>
                        <td className="py-1 pr-2 font-mono text-slate-300">
                          {formatEventClock(event.gameClock)}
                        </td>
                        <td className="py-1 text-slate-200">
                          {describeEvent(event, report.teamNames, language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-8 grid grid-cols-2 gap-8 text-center text-[11px] text-slate-400">
              <div className="border-t border-slate-600 pt-1">
                {t('signatureOfficial')}
              </div>
              <div className="border-t border-slate-600 pt-1">
                {t('signatureTeam')}
              </div>
            </div>
          </section>

          <section className="no-print flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              {t('savedMatches')}
            </h3>
            {records.length === 0 ? (
              <p className="text-xs text-slate-500">{t('noSavedMatches')}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {records.map((record) => (
                  <div
                    key={record.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                      previewId === record.id
                        ? 'border-amber-400/60 bg-amber-400/10'
                        : 'border-slate-800 bg-slate-900/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewId(record.id);
                        setNotice('');
                      }}
                      className="flex flex-1 flex-col text-left"
                    >
                      <span className="text-xs font-semibold text-slate-200">
                        {record.teamNames.home || '—'} {record.home.score} :{' '}
                        {record.away.score} {record.teamNames.away || '—'}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {t('savedAt', { time: formatTimestamp(record.savedAt) })}
                      </span>
                    </button>
                    <ActionButton onClick={() => handleDelete(record.id)}>
                      {t('deleteMatch')}
                    </ActionButton>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
