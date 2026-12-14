import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { formatGameClock, formatShotClock } from './hooks/useGameTimer';
import { periodLabel, useGameStore } from './store/gameStore';
import type { TeamSide } from './store/gameStore';
import { SOUND_LABELS, SOUND_NAMES } from './utils/audioEngine';
import type { SoundName } from './utils/audioEngine';
import {
  readRoomFromUrl,
  startLiveRemote,
} from './utils/liveSync';
import type {
  LiveSnapshot,
  LiveStatus,
  RemoteClient,
  RemoteCommand,
} from './utils/liveSync';
import { soundColorButton } from './utils/soundStorage';
import type { SoundColor } from './utils/soundStorage';
import { useTranslation } from './utils/i18n';

const SCORE_TONES = {
  one: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 active:bg-emerald-500/25',
  two: 'border-sky-500/40 bg-sky-500/10 text-sky-300 active:bg-sky-500/25',
  three: 'border-violet-500/40 bg-violet-500/10 text-violet-300 active:bg-violet-500/25',
  minus: 'border-red-500/40 bg-red-500/10 text-red-300 active:bg-red-500/25',
} as const;

function RemoteButton({
  children,
  onClick,
  className = '',
  active = false,
}: {
  children: ReactNode;
  onClick: () => void;
  className?: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[2.75rem] rounded-xl border px-2 py-2 text-sm font-bold leading-tight transition-colors select-none ${
        active
          ? 'border-amber-400 bg-amber-400/15 text-amber-300'
          : 'border-slate-800 bg-slate-950/60 text-slate-300 active:bg-slate-800'
      } ${className}`}
    >
      {children}
    </button>
  );
}

function statusLabel(status: LiveStatus, t: (key: 'live' | 'waitingOperator' | 'connecting') => string) {
  if (status === 'live') return t('live');
  if (status === 'waiting') return t('waitingOperator');
  return t('connecting');
}

export default function RemoteView() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [autoScoreSound, setAutoScoreSound] = useState(true);
  const clientRef = useRef<RemoteClient | null>(null);
  const room = useMemo(() => readRoomFromUrl() ?? '—', []);

  useEffect(() => {
    const client = startLiveRemote(setStatus, (next) => {
      setSnapshot(next);
      if (next.language !== useGameStore.getState().language) {
        useGameStore.getState().setLanguage(next.language);
      }
    });
    clientRef.current = client;
    return () => {
      client.stop();
      clientRef.current = null;
    };
  }, []);

  const send = (action: RemoteCommand) => {
    clientRef.current?.send(action);
  };

  const addScore = (team: TeamSide, points: number) => {
    send({
      type: 'ADD_SCORE',
      team,
      points,
      sound: autoScoreSound && points > 0,
    });
  };

  const home = snapshot?.home;
  const away = snapshot?.away;
  const homeColor = snapshot?.teamColors.home ?? '#38bdf8';
  const awayColor = snapshot?.teamColors.away ?? '#f97316';
  const homeName = snapshot?.teamNames.home || t('teamHome');
  const awayName = snapshot?.teamNames.away || t('teamAway');
  const customSounds = snapshot?.customSounds ?? [];

  const scoreTone = status === 'live' ? 'text-emerald-400' : 'text-amber-400';

  return (
    <div className="min-h-screen overflow-y-auto bg-slate-950 px-3 pb-8 pt-3 text-slate-100">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold uppercase tracking-wider text-slate-100">
            {t('remoteTitle')}
          </h1>
          <p className="mt-0.5 text-[10px] leading-snug text-slate-500">
            {t('remoteSubtitle')}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span
            className={`flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${scoreTone}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status === 'live' ? 'bg-emerald-400' : 'animate-pulse bg-amber-400'
              }`}
            />
            {statusLabel(status, t)}
          </span>
          <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold tracking-[0.2em] text-emerald-300">
            {room}
          </span>
        </div>
      </header>

      <section className="mt-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-2">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="min-w-0 text-center">
            <p
              className="truncate text-[10px] font-bold uppercase tracking-widest"
              style={{ color: homeColor }}
            >
              {homeName}
            </p>
            <p
              className="clock-num text-5xl font-black leading-none"
              style={{ color: homeColor }}
            >
              {home?.score ?? 0}
            </p>
            <p className="mt-1 text-[10px] font-semibold text-slate-500">
              {t('foulsLabel')} {home?.fouls ?? 0} · {t('timeoutsLabel')}{' '}
              {home?.timeouts ?? 0}
            </p>
          </div>

          <div className="flex min-w-[5.5rem] flex-col items-center gap-1">
            <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              {snapshot ? periodLabel(snapshot.period, snapshot.regulationQuarters) : '—'}
            </span>
            <div className="text-center">
              <p className="text-[9px] font-semibold uppercase tracking-widest text-slate-500">
                {t('gameClock')}
              </p>
              <p className="clock-num text-xl font-black leading-none text-slate-100">
                {snapshot ? formatGameClock(snapshot.gameClock) : '—'}
              </p>
            </div>
            <div className="text-center">
              <p className="text-[9px] font-semibold uppercase tracking-widest text-slate-500">
                {t('shotClock')}
              </p>
              <p className="clock-num text-xl font-black leading-none text-amber-400">
                {snapshot ? formatShotClock(snapshot.shotClock) : '—'}
              </p>
            </div>
          </div>

          <div className="min-w-0 text-center">
            <p
              className="truncate text-[10px] font-bold uppercase tracking-widest"
              style={{ color: awayColor }}
            >
              {awayName}
            </p>
            <p
              className="clock-num text-5xl font-black leading-none"
              style={{ color: awayColor }}
            >
              {away?.score ?? 0}
            </p>
            <p className="mt-1 text-[10px] font-semibold text-slate-500">
              {t('foulsLabel')} {away?.fouls ?? 0} · {t('timeoutsLabel')}{' '}
              {away?.timeouts ?? 0}
            </p>
          </div>
        </div>
        {status !== 'live' ? (
          <p className="mt-2 rounded-lg bg-amber-500/10 px-2 py-1 text-center text-[10px] font-semibold text-amber-400">
            {t('remoteWaiting')}
          </p>
        ) : null}
      </section>

      <section className="mt-3 grid grid-cols-2 gap-2">
        {(['home', 'away'] as TeamSide[]).map((side) => {
          const name = side === 'home' ? homeName : awayName;
          const color = side === 'home' ? homeColor : awayColor;
          return (
            <div
              key={side}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-2"
            >
              <p
                className="mb-1.5 truncate text-center text-[10px] font-bold uppercase tracking-widest"
                style={{ color }}
              >
                {name}
              </p>
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => addScore(side, 1)}
                  className={`min-h-[2.5rem] rounded-lg border text-base font-black ${SCORE_TONES.one}`}
                >
                  +1
                </button>
                <button
                  type="button"
                  onClick={() => addScore(side, 2)}
                  className={`min-h-[2.5rem] rounded-lg border text-base font-black ${SCORE_TONES.two}`}
                >
                  +2
                </button>
                <button
                  type="button"
                  onClick={() => addScore(side, 3)}
                  className={`min-h-[2.5rem] rounded-lg border text-base font-black ${SCORE_TONES.three}`}
                >
                  +3
                </button>
                <button
                  type="button"
                  onClick={() => addScore(side, -1)}
                  className={`min-h-[2.5rem] rounded-lg border text-base font-black ${SCORE_TONES.minus}`}
                >
                  −1
                </button>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-1">
                <RemoteButton
                  onClick={() => send({ type: 'ADD_FOUL', team: side })}
                  className="min-h-[2.5rem] text-xs"
                >
                  {t('foulAdd')}
                </RemoteButton>
                <RemoteButton
                  onClick={() => send({ type: 'USE_TIMEOUT', team: side })}
                  className="min-h-[2.5rem] text-xs"
                >
                  {t('timeout')}
                </RemoteButton>
              </div>
            </div>
          );
        })}
      </section>

      <section className="mt-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-2">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            {t('remoteClockControls')}
          </h2>
          <RemoteButton
            onClick={() => setAutoScoreSound((value) => !value)}
            active={autoScoreSound}
            className="min-h-[1.75rem] px-2 py-0.5 text-[10px]"
          >
            {t('remoteAutoScore')} {autoScoreSound ? t('on') : t('off')}
          </RemoteButton>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <RemoteButton
            onClick={() => send({ type: 'TOGGLE_GAME_CLOCK' })}
            active={snapshot?.isGameClockRunning}
            className="min-h-[2.75rem] text-sm"
          >
            {snapshot?.isGameClockRunning ? `‖ ${t('pause')}` : `▶ ${t('start')}`}
          </RemoteButton>
          <RemoteButton
            onClick={() => send({ type: 'TOGGLE_SHOT_CLOCK' })}
            active={snapshot?.isShotClockRunning}
            className="min-h-[2.75rem] text-sm"
          >
            {snapshot?.isShotClockRunning ? t('pauseSC') : t('startSC')}
          </RemoteButton>
          <RemoteButton
            onClick={() => send({ type: 'RESET_SHOT_CLOCK', seconds: 24 })}
            className="min-h-[2.5rem] text-sm"
          >
            {t('reset24')}
          </RemoteButton>
          <RemoteButton
            onClick={() => send({ type: 'RESET_SHOT_CLOCK', seconds: 14 })}
            className="min-h-[2.5rem] text-sm"
          >
            {t('reset14')}
          </RemoteButton>
          <RemoteButton
            onClick={() => send({ type: 'SET_POSSESSION', team: 'home' })}
            active={snapshot?.possession === 'home'}
            className="min-h-[2.5rem] text-xs"
          >
            ◀ {t('possession')}
          </RemoteButton>
          <RemoteButton
            onClick={() => send({ type: 'SET_POSSESSION', team: 'away' })}
            active={snapshot?.possession === 'away'}
            className="min-h-[2.5rem] text-xs"
          >
            {t('possession')} ▶
          </RemoteButton>
        </div>
      </section>

      <section className="mt-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-2">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            {t('remoteSoundboard')}
          </h2>
          <span className="text-[9px] text-slate-600">
            {t('remoteSoundboardHint')}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {SOUND_NAMES.map((name: SoundName) => (
            <button
              key={name}
              type="button"
              onClick={() => send({ type: 'PLAY_SOUND', sound: name })}
              className="flex min-h-[3rem] flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-800 bg-slate-950/60 px-2 py-2 text-center text-slate-300 transition-colors active:border-amber-400 active:text-amber-300"
            >
              <span className="text-xs font-semibold leading-tight">
                {SOUND_LABELS[name]}
              </span>
            </button>
          ))}
          {customSounds.map((sound) => (
            <button
              key={sound.id}
              type="button"
              onClick={() => send({ type: 'PLAY_CUSTOM_SOUND', id: sound.id })}
              className={`flex min-h-[3rem] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-2 text-center transition-colors ${soundColorButton(
                sound.color as SoundColor,
              )}`}
            >
              <span className="max-w-full truncate text-xs font-semibold leading-tight">
                {sound.label}
              </span>
            </button>
          ))}
        </div>
        <RemoteButton
          onClick={() => send({ type: 'STOP_ALL_AUDIO' })}
          className="mt-2 min-h-[2.75rem] border-red-500/40 bg-red-500/10 text-sm text-red-300 active:bg-red-500/25"
        >
          {t('stopAllAudio')}
        </RemoteButton>
      </section>
    </div>
  );
}
