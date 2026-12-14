import { useEffect, useState } from 'react';
import { formatGameClock, formatShotClock } from './hooks/useGameTimer';
import { useWakeLock } from './hooks/useWakeLock';
import { halfOf, periodLabel, useGameStore } from './store/gameStore';
import type { TeamSide } from './store/gameStore';
import { startLiveDisplay } from './utils/liveSync';
import type { LiveStatus } from './utils/liveSync';
import { useTranslation } from './utils/i18n';

function TeamDisplay({ side }: { side: TeamSide }) {
  const { t } = useTranslation();
  const team = useGameStore((state) => state[side]);
  const teamName = useGameStore((state) => state.teamNames[side]);
  const teamColor = useGameStore((state) => state.teamColors[side]);
  const foulBonusLimit = useGameStore((state) => state.foulBonusLimit);
  const possession = useGameStore((state) => state.possession);

  const bonus = team.fouls >= foulBonusLimit;
  const slots = Math.max(foulBonusLimit, team.fouls);
  const hasBall = possession === side;

  return (
    <section
      className="relative flex h-full min-h-0 min-w-0 flex-col items-center justify-center gap-4 overflow-hidden rounded-3xl border px-4 py-6"
      style={{
        borderColor: `${teamColor}66`,
        background: `radial-gradient(circle at 50% 0%, ${teamColor}26, rgba(2, 6, 23, 0.65) 68%)`,
      }}
    >
      <div className="flex max-w-full items-center gap-3">
        {hasBall ? (
          <span className="text-xl leading-none" style={{ color: teamColor }}>
            ●
          </span>
        ) : null}
        <h2
          className="truncate text-center font-bold uppercase tracking-[0.18em]"
          style={{
            color: teamColor,
            fontSize: 'clamp(1.1rem, 2.4vw, 2.4rem)',
          }}
        >
          {teamName || (side === 'home' ? t('teamHome') : t('teamAway'))}
        </h2>
      </div>

      <div
        className="clock-num font-black leading-none"
        style={{ color: teamColor, fontSize: 'clamp(4.5rem, 15vw, 15rem)' }}
      >
        {team.score}
      </div>

      <div className="flex w-full flex-col items-center gap-2">
        <div className="flex items-baseline gap-3">
          <span className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] text-slate-400">
            {t('teamFoul')}
          </span>
          <span
            className={`clock-num text-3xl font-bold ${
              bonus ? 'text-red-400' : 'text-slate-200'
            }`}
          >
            {team.fouls}
          </span>
        </div>
        <div className="flex w-full min-w-[7rem] max-w-[18rem] gap-1.5">
          {Array.from({ length: slots }).map((_, index) => (
            <span
              key={index}
              className={`h-2 flex-1 rounded-full ${
                index < team.fouls
                  ? bonus
                    ? 'bg-red-500'
                    : 'bg-amber-400'
                  : 'bg-slate-800'
              }`}
            />
          ))}
        </div>
        <span
          className={`mt-1 rounded-full px-4 py-1 text-[0.65rem] font-black uppercase tracking-[0.3em] ${
            bonus
              ? 'animate-pulse bg-red-500/20 text-red-300'
              : 'bg-slate-800/70 text-slate-500'
          }`}
        >
          {bonus ? t('bonus') : t('foulLimit', { limit: foulBonusLimit })}
        </span>
      </div>
    </section>
  );
}

export default function DisplayView() {
  const { t } = useTranslation();
  const wakeLock = useWakeLock();
  const gameClock = useGameStore((state) => state.gameClock);
  const shotClock = useGameStore((state) => state.shotClock);
  const period = useGameStore((state) => state.period);
  const regulationQuarters = useGameStore((state) => state.regulationQuarters);
  const homeColor = useGameStore((state) => state.teamColors.home);
  const awayColor = useGameStore((state) => state.teamColors.away);
  const homeScore = useGameStore((state) => state.home.score);
  const awayScore = useGameStore((state) => state.away.score);
  const homeName = useGameStore((state) => state.teamNames.home);
  const awayName = useGameStore((state) => state.teamNames.away);
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const [shotFullscreen, setShotFullscreen] = useState(false);

  useEffect(() => {
    document.title = 'Display — Basketball Scoreboard';
    return startLiveDisplay(setStatus);
  }, []);

  useEffect(() => {
    if (!shotFullscreen) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShotFullscreen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [shotFullscreen]);

  const half = halfOf(period, regulationQuarters);
  const halfLabel =
    half === 'first'
      ? t('firstHalf')
      : half === 'second'
        ? t('secondHalf')
        : t('overtime');

  const shotClockColor =
    shotClock <= 0
      ? 'text-red-500'
      : shotClock <= 5
        ? 'text-red-400'
        : 'text-amber-400';

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 10% 25%, ${homeColor}1f, transparent 45%), radial-gradient(circle at 90% 25%, ${awayColor}1f, transparent 45%)`,
        }}
      />

      <div className="relative flex items-center justify-between gap-3 px-5 pt-4 text-[0.6rem] font-semibold uppercase tracking-[0.3em] text-slate-500 sm:px-7">
        <span className="truncate">{halfLabel}</span>
        <span
          className={`flex shrink-0 items-center gap-2 ${
            status === 'live' ? 'text-emerald-400' : 'text-amber-400'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              status === 'live' ? 'bg-emerald-400' : 'animate-pulse bg-amber-400'
            }`}
          />
          {status === 'live'
            ? t('live')
            : status === 'waiting'
              ? t('waitingOperator')
              : t('connecting')}
        </span>
        <span className="hidden truncate text-right xl:inline">
          {t('appTitle')}
        </span>
        {wakeLock === 'active' ? (
          <span
            className="hidden shrink-0 items-center gap-2 text-emerald-500 lg:flex"
            title={t('wakeLockActive')}
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {t('wakeLockActive')}
          </span>
        ) : null}
      </div>

      <main className="relative grid min-h-0 grid-cols-1 gap-3 p-4 sm:gap-4 sm:p-5 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,1.05fr)_minmax(0,1fr)]">
        <TeamDisplay side="home" />

        <section className="flex h-full flex-col items-center justify-center gap-3 rounded-3xl border border-slate-800 bg-slate-900/40 px-4 py-6 sm:gap-5">
          <div className="flex items-center gap-3">
            <span className="text-[0.6rem] font-semibold uppercase tracking-[0.35em] text-slate-500">
              {t('quarter')}
            </span>
            <span className="clock-num rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-2xl font-bold text-amber-300 sm:text-3xl">
              {periodLabel(period, regulationQuarters)}
            </span>
          </div>

          <div className="text-center">
            <div className="text-[0.6rem] font-semibold uppercase tracking-[0.35em] text-slate-500">
              {t('gameClock')}
            </div>
            <div
              className={`clock-num font-black leading-none ${
                gameClock <= 0 ? 'text-red-500' : 'text-slate-100'
              }`}
              style={{ fontSize: 'clamp(3rem, 9.5vw, 9.5rem)' }}
            >
              {formatGameClock(gameClock)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShotFullscreen(true)}
            className="group w-full rounded-2xl text-center transition-colors hover:bg-amber-400/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            title="Tap untuk Fullscreen Shot Clock"
          >
            <div className="flex items-center justify-center gap-2 text-[0.6rem] font-semibold uppercase tracking-[0.35em] text-slate-500">
              <span>{t('shotClock')}</span>
              <span className="text-[0.55rem] text-slate-600 opacity-0 transition-opacity group-hover:opacity-100">
                ⛶
              </span>
            </div>
            <div
              className={`clock-num font-black leading-none ${shotClockColor}`}
              style={{ fontSize: 'clamp(2.5rem, 6.5vw, 6.5rem)' }}
            >
              {formatShotClock(shotClock)}
            </div>
          </button>

          <div className="text-[0.55rem] font-semibold uppercase tracking-[0.4em] text-slate-600">
            {halfLabel}
          </div>
        </section>

        <TeamDisplay side="away" />
      </main>

      <footer className="relative flex items-center justify-center gap-3 px-5 pb-4 text-[0.6rem] font-semibold uppercase tracking-[0.35em] text-slate-600">
        <span>{periodLabel(period, regulationQuarters)}</span>
        <span>·</span>
        <span>{halfLabel}</span>
      </footer>

      {shotFullscreen ? (
        <div
          className="fixed inset-0 z-50 flex cursor-pointer flex-col overflow-hidden bg-slate-950 text-slate-100"
          onClick={() => setShotFullscreen(false)}
          role="button"
          tabIndex={0}
          aria-label={t('shotClock')}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setShotFullscreen(false);
            }
          }}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 8% 12%, ${homeColor}26, transparent 40%), radial-gradient(circle at 92% 12%, ${awayColor}26, transparent 40%)`,
            }}
          />

          <div className="relative flex items-center justify-between gap-3 px-5 pt-3">
            <div className="flex min-w-0 items-baseline gap-2">
              <span
                className="truncate text-[0.65rem] font-bold uppercase tracking-[0.3em]"
                style={{ color: homeColor }}
              >
                {homeName}
              </span>
              <span className="clock-num text-2xl font-black text-slate-100 sm:text-3xl">
                {homeScore}
              </span>
            </div>

            <div className="flex shrink-0 flex-col items-center">
              <span className="text-[0.5rem] font-semibold uppercase tracking-[0.3em] text-slate-500">
                {t('gameClock')}
              </span>
              <span
                className={`clock-num text-2xl font-bold leading-none sm:text-3xl ${
                  gameClock <= 0 ? 'text-red-500' : 'text-slate-100'
                }`}
              >
                {formatGameClock(gameClock)}
              </span>
            </div>

            <div className="flex min-w-0 items-baseline justify-end gap-2">
              <span className="clock-num text-2xl font-black text-slate-100 sm:text-3xl">
                {awayScore}
              </span>
              <span
                className="truncate text-[0.65rem] font-bold uppercase tracking-[0.3em]"
                style={{ color: awayColor }}
              >
                {awayName}
              </span>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center">
            <span
              className={`clock-num font-black leading-none ${shotClockColor}`}
              style={{ fontSize: 'min(64vh, 52vw)' }}
            >
              {formatShotClock(shotClock)}
            </span>
          </div>

          <div className="relative flex items-center justify-center gap-3 px-5 pb-4 text-[0.55rem] font-semibold uppercase tracking-[0.35em] text-slate-600">
            <span>{periodLabel(period, regulationQuarters)}</span>
            <span>·</span>
            <span>{halfLabel}</span>
            <span>·</span>
            <span>{t('shotClock')}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
