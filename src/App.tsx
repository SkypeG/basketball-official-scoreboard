import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useGameTimer } from './hooks/useGameTimer';
import { useWakeLock } from './hooks/useWakeLock';
import {
  SHOT_CLOCK_LONG,
  SHOT_CLOCK_SHORT,
  halfOf,
  normalizeKey,
  periodLabel,
  useGameStore,
} from './store/gameStore';
import type { KeymapAction, TeamSide } from './store/gameStore';
import { SOUND_LABELS, SOUND_NAMES, audioEngine } from './utils/audioEngine';
import type { SoundName } from './utils/audioEngine';
import CustomSoundboardManager from './components/CustomSoundboardManager';
import SettingsModal from './components/SettingsModal';
import MatchHistoryModal from './components/MatchHistoryModal';
import DisplaySyncModal from './components/DisplaySyncModal';
import { setRemoteCustomSounds, startLiveController } from './utils/liveSync';
import {
  listBuiltinSounds,
  listCustomSounds,
  soundColorButton,
  toBuiltinSound,
  toCustomSound,
} from './utils/soundStorage';
import type { BuiltinSound, CustomSound } from './utils/soundStorage';
import { useTranslation } from './utils/i18n';
import { describeEvent, formatEventClock } from './utils/playByPlay';

const SMART_TRIGGER_SECONDS = 10;

const SOUNDBOARD_ITEMS: { name: SoundName; hint: string }[] = [
  { name: 'gameHorn', hint: 'Game Clock 0.0' },
  { name: 'shotClockBuzzer', hint: 'Shot Clock 0.0' },
  { name: 'organCharge', hint: 'Charge!' },
  { name: 'defenseBeat', hint: 'D-Fence' },
  { name: 'refereeWhistle', hint: 'Wasit' },
  { name: 'crowdCheer', hint: 'Sorak' },
  { name: 'score', hint: 'Auto: +1 / +2 / +3' },
];

const SMART_SOUNDS = new Set<SoundName>(['organCharge', 'defenseBeat']);

function ControlButton({
  children,
  onClick,
  active = false,
  disabled = false,
  className = '',
}: {
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`min-h-[2.5rem] rounded-xl border px-2 py-1.5 text-xs font-bold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? 'border-amber-400 bg-amber-400/15 text-amber-300'
          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:text-slate-100'
      } ${className}`}
    >
      {children}
    </button>
  );
}

type ScoreTone = 'one' | 'two' | 'three' | 'minus';

const SCORE_TONE_CLASSES: Record<ScoreTone, string> = {
  one: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 active:bg-emerald-500/25 hover:border-emerald-400 hover:text-emerald-200',
  two: 'border-sky-500/40 bg-sky-500/10 text-sky-300 active:bg-sky-500/25 hover:border-sky-400 hover:text-sky-200',
  three:
    'border-violet-500/40 bg-violet-500/10 text-violet-300 active:bg-violet-500/25 hover:border-violet-400 hover:text-violet-200',
  minus: 'border-red-500/40 bg-red-500/10 text-red-300 active:bg-red-500/25 hover:border-red-400 hover:text-red-200',
};

function ScoreButton({
  children,
  onClick,
  tone,
}: {
  children: ReactNode;
  onClick: () => void;
  tone: ScoreTone;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[3.25rem] rounded-xl border px-1 py-2 text-lg font-black transition-colors select-none ${SCORE_TONE_CLASSES[tone]}`}
    >
      {children}
    </button>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min = 0,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
}) {
  return (
    <label className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
      <span className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </span>
      <input
        type="number"
        min={min}
        value={value}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isNaN(next)) return;
          onChange(next);
        }}
        className="w-16 shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-center text-sm font-semibold text-slate-100 outline-none focus:border-amber-400"
      />
    </label>
  );
}

function TeamStats({ side }: { side: TeamSide }) {
  const { t } = useTranslation();
  const team = useGameStore((state) => state[side]);
  const foulBonusLimit = useGameStore((state) => state.foulBonusLimit);
  const addTeamFoul = useGameStore((state) => state.addTeamFoul);
  const removeTeamFoul = useGameStore((state) => state.removeTeamFoul);
  const useTimeout = useGameStore((state) => state.useTimeout);
  const restoreTimeout = useGameStore((state) => state.restoreTimeout);
  const [open, setOpen] = useState(false);

  const bonus = team.fouls >= foulBonusLimit;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-1 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500"
        aria-expanded={open}
      >
        <span className="flex items-center gap-1">
          {t('teamFoul')}
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] ${
              bonus ? 'bg-red-500/20 text-red-300' : 'text-slate-200'
            }`}
          >
            {team.fouls}
          </span>
          {bonus ? <span className="text-red-400">{t('bonus')}</span> : null}
        </span>
        <span className="flex items-center gap-1">
          {t('timeout')}
          <span className="rounded-full bg-sky-500/10 px-1.5 py-0.5 text-[11px] text-sky-300">
            {team.timeouts}
          </span>
          <span className="text-slate-400">{open ? '▾' : '▸'}</span>
        </span>
      </button>

      {open ? (
        <div className="grid grid-cols-2 gap-1.5 border-t border-slate-800 p-1.5">
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/60 p-1">
            <button
              type="button"
              onClick={() => removeTeamFoul(side)}
              className="min-h-[2.25rem] min-w-[2.25rem] rounded-lg bg-slate-800 text-base font-bold text-slate-300"
            >
              −
            </button>
            <span
              className={`clock-num flex-1 text-center text-xl font-bold ${
                bonus ? 'text-red-400' : 'text-slate-200'
              }`}
            >
              {team.fouls}
            </span>
            <button
              type="button"
              onClick={() => addTeamFoul(side)}
              className="min-h-[2.25rem] min-w-[2.25rem] rounded-lg bg-slate-800 text-base font-bold text-slate-200"
            >
              +
            </button>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/60 p-1">
            <button
              type="button"
              onClick={() => useTimeout(side)}
              disabled={team.timeouts <= 0}
              className="min-h-[2.25rem] flex-1 rounded-lg bg-slate-800 px-1 text-[10px] font-bold uppercase text-slate-200 disabled:opacity-40"
            >
              {t('use')}
            </button>
            <span className="clock-num text-center text-xl font-bold text-sky-300">
              {team.timeouts}
            </span>
            <button
              type="button"
              onClick={() => restoreTimeout(side)}
              className="min-h-[2.25rem] min-w-[2.25rem] rounded-lg bg-slate-800 text-base font-bold text-slate-200"
            >
              +
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TeamPanel({
  side,
  autoScoreSound,
}: {
  side: TeamSide;
  autoScoreSound: boolean;
}) {
  const { t } = useTranslation();
  const team = useGameStore((state) => state[side]);
  const teamName = useGameStore((state) => state.teamNames[side]);
  const teamColor = useGameStore((state) => state.teamColors[side]);
  const possession = useGameStore((state) => state.possession);
  const addScore = useGameStore((state) => state.addScore);
  const correctScore = useGameStore((state) => state.correctScore);
  const setPossession = useGameStore((state) => state.setPossession);

  const handleAddScore = (points: number) => {
    addScore(side, points);
    if (autoScoreSound && points > 0) {
      audioEngine.play('score');
    }
  };

  const hasPossession = possession === side;
  const arrow = side === 'home' ? '◀' : '▶';

  return (
    <section className="flex min-h-0 min-w-0 flex-col gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/70 p-1.5 sm:p-2">
      <div
        className="rounded-xl border bg-slate-950/60 px-2 py-1.5 text-center"
        style={{ borderColor: teamColor }}
      >
        <div className="flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-widest">
          <span className="min-w-0 truncate" style={{ color: teamColor }}>
            {teamName || '—'}
          </span>
          <button
            type="button"
            onClick={() => setPossession(side)}
            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-wider transition-colors ${
              hasPossession
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-slate-800 text-slate-500 hover:text-slate-300'
            }`}
          >
            {hasPossession ? `${arrow} ${t('ball')}` : t('ball')}
          </button>
        </div>
        <div
          className="clock-num font-black leading-none"
          style={{
            color: teamColor,
            fontSize: 'clamp(3rem, 13vh, 9rem)',
          }}
        >
          {team.score}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        <ScoreButton tone="one" onClick={() => handleAddScore(1)}>
          +1
        </ScoreButton>
        <ScoreButton tone="two" onClick={() => handleAddScore(2)}>
          +2
        </ScoreButton>
        <ScoreButton tone="three" onClick={() => handleAddScore(3)}>
          +3
        </ScoreButton>
        <ScoreButton tone="minus" onClick={() => correctScore(side)}>
          −1
        </ScoreButton>
      </div>

      <TeamStats side={side} />
    </section>
  );
}

function Soundboard({
  smartTrigger,
  autoCue,
  onToggleAutoCue,
  autoScoreSound,
  onToggleAutoScoreSound,
  customSounds,
  hiddenBuiltinSounds,
  onOpenManager,
}: {
  smartTrigger: boolean;
  autoCue: boolean;
  onToggleAutoCue: () => void;
  autoScoreSound: boolean;
  onToggleAutoScoreSound: () => void;
  customSounds: CustomSound[];
  hiddenBuiltinSounds: Set<SoundName>;
  onOpenManager: () => void;
}) {
  const { t } = useTranslation();
  const visibleBuiltins = SOUNDBOARD_ITEMS.filter(
    (item) => !hiddenBuiltinSounds.has(item.name),
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500">
          {smartTrigger ? t('smartTriggerOn') : t('smartTriggerOff')}
        </p>
        <div className="flex flex-wrap gap-2">
          <ControlButton onClick={onOpenManager} className="px-3 py-2 text-xs">
            {t('manageSounds')}
          </ControlButton>
          <ControlButton
            onClick={onToggleAutoCue}
            active={autoCue}
            className="px-3 py-2 text-xs"
          >
            {t('autoCue')} {autoCue ? t('on') : t('off')}
          </ControlButton>
          <ControlButton
            onClick={onToggleAutoScoreSound}
            active={autoScoreSound}
            className="px-3 py-2 text-xs"
          >
            {t('autoScoreSound')} {autoScoreSound ? t('on') : t('off')}
          </ControlButton>
          <ControlButton
            onClick={() => audioEngine.stopAll()}
            className="border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 hover:border-red-400 hover:text-red-200"
          >
            {t('stopAllAudio')}
          </ControlButton>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {visibleBuiltins.map((item) => {
          const highlighted = smartTrigger && SMART_SOUNDS.has(item.name);
          return (
            <button
              key={item.name}
              type="button"
              onClick={() => audioEngine.play(item.name)}
              className={`flex min-h-[3rem] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition-colors ${
                highlighted
                  ? 'animate-pulse border-amber-400 bg-amber-400/15 text-amber-300 ring-2 ring-amber-400/60'
                  : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:text-slate-100'
              }`}
            >
              <span className="text-sm font-semibold">{SOUND_LABELS[item.name]}</span>
              <span
                className={`text-[10px] font-medium uppercase tracking-wider ${
                  highlighted ? 'text-amber-400/80' : 'text-slate-500'
                }`}
              >
                {item.hint}
              </span>
            </button>
          );
        })}
        {customSounds.map((sound) => (
          <button
            key={sound.id}
            type="button"
            onClick={() => audioEngine.playCustomSound(sound.id)}
            className={`flex min-h-[3rem] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition-colors ${soundColorButton(
              sound.color,
            )}`}
          >
            <span className="max-w-full truncate text-sm font-semibold">
              {sound.label}
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider opacity-70">
              Key {sound.shortcut.toUpperCase()}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

type Drawer = 'soundboard' | 'controls' | 'log' | null;

export default function App() {
  const { t, language, setLanguage } = useTranslation();
  const wakeLock = useWakeLock();
  const {
    gameClock,
    shotClock,
    gameClockDisplay,
    shotClockDisplay,
    isGameClockRunning,
    isShotClockRunning,
    syncShotClock,
    toggleGameClock,
    toggleShotClock,
    setSyncShotClock,
    resetGameClock,
    resetShotClock,
  } = useGameTimer();

  const period = useGameStore((state) => state.period);
  const possession = useGameStore((state) => state.possession);
  const foulBonusLimit = useGameStore((state) => state.foulBonusLimit);
  const timeoutsFirstHalf = useGameStore((state) => state.timeoutsFirstHalf);
  const timeoutsSecondHalf = useGameStore((state) => state.timeoutsSecondHalf);
  const timeoutsOvertime = useGameStore((state) => state.timeoutsOvertime);
  const regulationQuarters = useGameStore((state) => state.regulationQuarters);
  const quarterMinutes = useGameStore((state) => state.quarterMinutes);
  const overtimeMinutes = useGameStore((state) => state.overtimeMinutes);

  const nextPeriod = useGameStore((state) => state.nextPeriod);
  const previousPeriod = useGameStore((state) => state.previousPeriod);
  const setPossession = useGameStore((state) => state.setPossession);
  const resetTeamFouls = useGameStore((state) => state.resetTeamFouls);
  const resetGame = useGameStore((state) => state.resetGame);
  const setFoulBonusLimit = useGameStore((state) => state.setFoulBonusLimit);
  const setTimeoutsConfig = useGameStore((state) => state.setTimeoutsConfig);
  const events = useGameStore((state) => state.events);
  const teamNames = useGameStore((state) => state.teamNames);
  const undoLastAction = useGameStore((state) => state.undoLastAction);
  const clearEvents = useGameStore((state) => state.clearEvents);
  const canUndo = useGameStore((state) => state.undoStack.length > 0);

  const [autoCue, setAutoCue] = useState(false);
  const [autoScoreSound, setAutoScoreSound] = useState(true);
  const [customSounds, setCustomSounds] = useState<CustomSound[]>([]);
  const [builtinSounds, setBuiltinSounds] = useState<BuiltinSound[]>([]);
  const [managerOpen, setManagerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [displaySyncOpen, setDisplaySyncOpen] = useState(false);
  const [drawer, setDrawer] = useState<Drawer>(null);
  const prevGameClockRef = useRef(gameClock);
  const prevShotClockRef = useRef(shotClock);
  const prevCueClockRef = useRef(gameClock);
  const prevGameRunningRef = useRef(isGameClockRunning);
  const autoScoreSoundRef = useRef(autoScoreSound);
  autoScoreSoundRef.current = autoScoreSound;

  const refreshSounds = useCallback(async () => {
    const [storedCustom, storedBuiltin] = await Promise.all([
      listCustomSounds(),
      listBuiltinSounds(),
    ]);

    setCustomSounds(storedCustom.map(toCustomSound));
    setBuiltinSounds(storedBuiltin.map(toBuiltinSound));

    const activeOverrides = new Set<SoundName>();
    storedBuiltin.forEach((sound) => {
      if (sound.blob) activeOverrides.add(sound.name);
    });
    SOUND_NAMES.forEach((name) => {
      if (!activeOverrides.has(name)) audioEngine.forgetBuiltinSound(name);
    });

    await Promise.all([
      audioEngine.preloadAllFallbacks(),
      ...storedCustom.map((sound) => audioEngine.preloadCustomSound(sound)),
      ...storedBuiltin
        .filter((sound) => sound.blob)
        .map((sound) => audioEngine.preloadBuiltinSound(sound)),
    ]);
  }, []);

  const hiddenBuiltinSounds = useMemo(
    () =>
      new Set(
        builtinSounds
          .filter((sound) => sound.hidden)
          .map((sound) => sound.name),
      ),
    [builtinSounds],
  );

  useEffect(() => {
    const unlock = () => audioEngine.unlock();
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    setRemoteCustomSounds(
      customSounds
        .filter((sound) => !sound.hidden)
        .map((sound) => ({
          id: sound.id,
          label: sound.label,
          color: sound.color,
        })),
    );
  }, [customSounds]);

  useEffect(() => startLiveController(), []);

  useEffect(() => {
    void refreshSounds().catch((error) => {
      console.error('Gagal memuat soundboard dari IndexedDB.', error);
    });
  }, [refreshSounds]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest?.('[data-key-capture]'))
      ) {
        return;
      }

      const state = useGameStore.getState();
      const pressed = normalizeKey(event.key);
      const action = (Object.keys(state.keymap) as KeymapAction[]).find(
        (candidate) =>
          state.keymap[candidate] !== '' && state.keymap[candidate] === pressed,
      );

      if (action) {
        event.preventDefault();
        switch (action) {
          case 'toggleGameClock':
            state.toggleGameClock();
            break;
          case 'resetShotClock24':
            state.resetShotClock(SHOT_CLOCK_LONG);
            break;
          case 'resetShotClock14':
            state.resetShotClock(SHOT_CLOCK_SHORT);
            break;
          case 'homeAddScore':
            state.addScore('home', 1);
            if (autoScoreSoundRef.current) audioEngine.play('score');
            break;
          case 'awayAddScore':
            state.addScore('away', 1);
            if (autoScoreSoundRef.current) audioEngine.play('score');
            break;
          case 'nextPeriod':
            state.nextPeriod();
            break;
        }
        return;
      }

      if (event.key.length !== 1) return;
      const key = event.key.toLowerCase();
      const sound = customSounds.find(
        (item) => !item.hidden && item.shortcut === key,
      );
      if (!sound) return;
      event.preventDefault();
      audioEngine.playCustomSound(sound.id);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [customSounds]);

  useEffect(() => {
    const prev = prevGameClockRef.current;
    if (prev > 0 && gameClock <= 0) {
      audioEngine.play('gameHorn');
    }
    prevGameClockRef.current = gameClock;
  }, [gameClock]);

  useEffect(() => {
    const wasRunning = prevGameRunningRef.current;
    if (!wasRunning && isGameClockRunning && gameClock > 0) {
      audioEngine.play('gameHorn');
    }
    prevGameRunningRef.current = isGameClockRunning;
  }, [isGameClockRunning, gameClock]);

  useEffect(() => {
    const prev = prevShotClockRef.current;
    if (prev > 0 && shotClock <= 0) {
      audioEngine.play('shotClockBuzzer');
    }
    prevShotClockRef.current = shotClock;
  }, [shotClock]);

  const smartTrigger =
    isGameClockRunning && gameClock > 0 && gameClock <= SMART_TRIGGER_SECONDS;

  useEffect(() => {
    const prev = prevCueClockRef.current;
    const entered = prev > SMART_TRIGGER_SECONDS && gameClock <= SMART_TRIGGER_SECONDS;
    if (entered && gameClock > 0 && isGameClockRunning && autoCue) {
      audioEngine.play('organCharge');
    }
    prevCueClockRef.current = gameClock;
  }, [gameClock, isGameClockRunning, autoCue]);

  const half = halfOf(period, regulationQuarters);
  const halfLabel =
    half === 'first'
      ? t('firstHalf')
      : half === 'second'
        ? t('secondHalf')
        : t('overtime');

  const toggleDrawer = (next: Exclude<Drawer, null>) =>
    setDrawer((current) => (current === next ? null : next));

  return (
    <div className="min-h-screen overflow-y-auto bg-slate-950">
      <div className="flex min-h-[100dvh] flex-col">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-2 py-1.5 sm:px-3">
        <h1 className="min-w-0 truncate text-xs font-bold uppercase tracking-wider text-slate-200">
          {t('appTitle')}
        </h1>
        <div className="flex shrink-0 items-center gap-1.5">
          {wakeLock === 'active' ? (
            <span
              className="hidden items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-emerald-300 md:inline-flex"
              title={t('wakeLockActive')}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {t('wakeLockActive')}
            </span>
          ) : null}
          <div className="flex overflow-hidden rounded-lg border border-slate-700">
            <button
              type="button"
              onClick={() => setLanguage('id')}
              className={`min-h-[2rem] px-2 py-1 text-[11px] font-bold transition-colors ${
                language === 'id'
                  ? 'bg-amber-400/15 text-amber-300'
                  : 'bg-slate-950/60 text-slate-400 hover:text-slate-200'
              }`}
              aria-pressed={language === 'id'}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`min-h-[2rem] border-l border-slate-700 px-2 py-1 text-[11px] font-bold transition-colors ${
                language === 'en'
                  ? 'bg-amber-400/15 text-amber-300'
                  : 'bg-slate-950/60 text-slate-400 hover:text-slate-200'
              }`}
              aria-pressed={language === 'en'}
            >
              EN
            </button>
          </div>
          <button
            type="button"
            onClick={() => setDisplaySyncOpen(true)}
            className="min-h-[2rem] whitespace-nowrap rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 transition-colors hover:border-emerald-400 hover:text-emerald-200"
          >
            ▦ <span className="hidden sm:inline">{t('displaySync')}</span>
          </button>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="min-h-[2rem] whitespace-nowrap rounded-lg border border-slate-700 bg-slate-950/60 px-2 py-1 text-[11px] font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100"
          >
            ▤ <span className="hidden sm:inline">{t('history')}</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-h-[2rem] whitespace-nowrap rounded-lg border border-slate-700 bg-slate-950/60 px-2 py-1 text-[11px] font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100"
          >
            ⚙ <span className="hidden sm:inline">{t('settings')}</span>
          </button>
        </div>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)] gap-1.5 p-1.5 sm:gap-2 sm:p-2">
        <TeamPanel side="home" autoScoreSound={autoScoreSound} />

        <section className="flex min-h-0 min-w-0 flex-col gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/70 p-1.5 sm:gap-2 sm:p-2">
          <div className="flex items-center justify-between gap-1 rounded-xl border border-slate-800 bg-slate-950/60 px-2 py-1">
            <div className="flex items-baseline gap-1.5">
              <span className="clock-num text-2xl font-black leading-none text-amber-300">
                {periodLabel(period, regulationQuarters)}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {halfLabel}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                {t('possession')}
              </span>
              <button
                type="button"
                onClick={() => setPossession('home')}
                className={`min-h-[1.75rem] rounded-lg border px-1.5 text-[10px] font-bold ${
                  possession === 'home'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                ◀
              </button>
              <button
                type="button"
                onClick={() => setPossession('away')}
                className={`min-h-[1.75rem] rounded-lg border px-1.5 text-[10px] font-bold ${
                  possession === 'away'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                ▶
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2 py-1 text-center">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              {t('gameClock')}
            </div>
            <div
              className={`clock-num font-black leading-none ${
                gameClock <= 0
                  ? 'text-red-500'
                  : gameClock < 60
                    ? 'text-amber-400'
                    : 'text-slate-100'
              }`}
              style={{ fontSize: 'clamp(2.75rem, 12vh, 8rem)' }}
            >
              {gameClockDisplay}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2 py-1 text-center">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              <span>{t('shotClock')}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] ${
                  syncShotClock
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {syncShotClock ? t('auto') : t('manual')}
              </span>
            </div>
            <div
              className={`clock-num font-black leading-none ${
                shotClock <= 0
                  ? 'text-red-500'
                  : shotClock <= 5
                    ? 'text-red-400'
                    : 'text-amber-400'
              }`}
              style={{ fontSize: 'clamp(2.25rem, 9vh, 6rem)' }}
            >
              {shotClockDisplay}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
            <ControlButton
              onClick={toggleGameClock}
              active={isGameClockRunning}
              className="col-span-2 min-h-[3.5rem] text-lg"
            >
              {isGameClockRunning ? `‖ ${t('pause')}` : `▶ ${t('start')}`}
            </ControlButton>
            <ControlButton
              onClick={() => resetShotClock(SHOT_CLOCK_LONG)}
              className="min-h-[3.25rem] text-lg"
            >
              {t('reset24')}
            </ControlButton>
            <ControlButton
              onClick={() => resetShotClock(SHOT_CLOCK_SHORT)}
              className="min-h-[3.25rem] text-lg"
            >
              {t('reset14')}
            </ControlButton>
            <ControlButton
              onClick={toggleShotClock}
              active={isShotClockRunning}
              className="min-h-[3.25rem] text-lg"
            >
              {isShotClockRunning ? t('pauseSC') : t('startSC')}
            </ControlButton>
            <ControlButton
              onClick={() => setSyncShotClock(!syncShotClock)}
              active={syncShotClock}
              className="min-h-[2.75rem]"
            >
              {t('sync')} {syncShotClock ? t('on') : t('off')}
            </ControlButton>
          </div>

          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            <ControlButton onClick={previousPeriod} disabled={period <= 1}>
              ◀
            </ControlButton>
            <ControlButton
              onClick={() =>
                resetGameClock(
                  (period > regulationQuarters
                    ? overtimeMinutes
                    : quarterMinutes) * 60,
                )
              }
            >
              {t('resetGameClock')}
            </ControlButton>
            <ControlButton onClick={nextPeriod} active>
              {t('nextQuarter')} ▶
            </ControlButton>
          </div>
        </section>

        <TeamPanel side="away" autoScoreSound={autoScoreSound} />
      </main>

      <footer className="flex shrink-0 items-center gap-1.5 border-t border-slate-800 bg-slate-950 px-1.5 py-1.5 sm:px-2">
        <button
          type="button"
          onClick={() => toggleDrawer('soundboard')}
          className={`min-h-[2.25rem] rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
            drawer === 'soundboard'
              ? 'border-amber-400 bg-amber-400/15 text-amber-300'
              : 'border-slate-700 bg-slate-900 text-slate-300'
          }`}
        >
          ♪ {t('soundboardZone')} {drawer === 'soundboard' ? '▾' : '▸'}
        </button>
        <button
          type="button"
          onClick={() => toggleDrawer('controls')}
          className={`min-h-[2.25rem] rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
            drawer === 'controls'
              ? 'border-amber-400 bg-amber-400/15 text-amber-300'
              : 'border-slate-700 bg-slate-900 text-slate-300'
          }`}
        >
          ⚙ {t('matchControls')} {drawer === 'controls' ? '▾' : '▸'}
        </button>
        <button
          type="button"
          onClick={() => toggleDrawer('log')}
          className={`min-h-[2.25rem] rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
            drawer === 'log'
              ? 'border-amber-400 bg-amber-400/15 text-amber-300'
              : 'border-slate-700 bg-slate-900 text-slate-300'
          }`}
        >
          ▤ {t('eventLog')} {drawer === 'log' ? '▾' : '▸'}
        </button>
        <div className="ml-auto flex items-center gap-1.5">
          <ControlButton
            onClick={undoLastAction}
            disabled={!canUndo}
            className="min-h-[2.25rem] px-2.5 py-1 text-[11px]"
          >
            ↩ {t('undo')}
          </ControlButton>
          <ControlButton
            onClick={resetGame}
            className="min-h-[2.25rem] px-2.5 py-1 text-[11px]"
          >
            {t('resetGame')}
          </ControlButton>
        </div>
      </footer>
      </div>

      {drawer ? (
        <div className="border-t border-slate-800 bg-slate-950 p-2 pb-6">
          {drawer === 'soundboard' ? (
            <Soundboard
              smartTrigger={smartTrigger}
              autoCue={autoCue}
              onToggleAutoCue={() => setAutoCue((value) => !value)}
              autoScoreSound={autoScoreSound}
              onToggleAutoScoreSound={() => setAutoScoreSound((value) => !value)}
              customSounds={customSounds.filter((sound) => !sound.hidden)}
              hiddenBuiltinSounds={hiddenBuiltinSounds}
              onOpenManager={() => setManagerOpen(true)}
            />
          ) : null}

          {drawer === 'controls' ? (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <NumberField
                  label={t('foulBonusLimit')}
                  value={foulBonusLimit}
                  min={1}
                  onChange={setFoulBonusLimit}
                />
                <NumberField
                  label={`${t('timeout')} ${t('firstHalf')}`}
                  value={timeoutsFirstHalf}
                  onChange={(value) => setTimeoutsConfig({ first: value })}
                />
                <NumberField
                  label={`${t('timeout')} ${t('secondHalf')}`}
                  value={timeoutsSecondHalf}
                  onChange={(value) => setTimeoutsConfig({ second: value })}
                />
                <NumberField
                  label={`${t('timeout')} OT`}
                  value={timeoutsOvertime}
                  onChange={(value) => setTimeoutsConfig({ overtime: value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <ControlButton onClick={previousPeriod} disabled={period <= 1}>
                  {t('previousQuarter')}
                </ControlButton>
                <ControlButton onClick={nextPeriod} active>
                  {t('nextQuarter')}
                </ControlButton>
                <ControlButton onClick={resetTeamFouls}>
                  {t('resetFoul')}
                </ControlButton>
                <ControlButton onClick={undoLastAction} disabled={!canUndo}>
                  ↩ {t('undo')}
                </ControlButton>
              </div>
            </div>
          ) : null}

          {drawer === 'log' ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {t('eventsCount', { count: events.length })}
                </span>
                <div className="flex gap-2">
                  <ControlButton
                    onClick={undoLastAction}
                    disabled={!canUndo}
                    className="px-3 py-1 text-xs"
                  >
                    ↩ {t('undo')}
                  </ControlButton>
                  <ControlButton
                    onClick={clearEvents}
                    disabled={events.length === 0}
                    className="px-3 py-1 text-xs"
                  >
                    {t('clearEvents')}
                  </ControlButton>
                </div>
              </div>
              {events.length === 0 ? (
                <p className="text-xs text-slate-500">{t('eventLogEmpty')}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {events
                    .slice(-30)
                    .reverse()
                    .map((event) => (
                      <li
                        key={event.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs"
                      >
                        <span className="truncate text-slate-300">
                          {describeEvent(event, teamNames, language)}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-slate-500">
                          {periodLabel(event.period, regulationQuarters)} ·{' '}
                          {formatEventClock(event.gameClock)}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {managerOpen ? (
        <CustomSoundboardManager
          sounds={customSounds}
          builtinSounds={builtinSounds}
          onClose={() => setManagerOpen(false)}
          onChanged={refreshSounds}
        />
      ) : null}

      {settingsOpen ? (
        <SettingsModal onClose={() => setSettingsOpen(false)} />
      ) : null}

      {historyOpen ? (
        <MatchHistoryModal onClose={() => setHistoryOpen(false)} />
      ) : null}

      {displaySyncOpen ? (
        <DisplaySyncModal onClose={() => setDisplaySyncOpen(false)} />
      ) : null}
    </div>
  );
}
