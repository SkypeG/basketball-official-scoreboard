import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { StateStorage } from 'zustand/middleware';

export const GAME_CLOCK_DEFAULT = 7 * 60;
export const SHOT_CLOCK_LONG = 24;
export const SHOT_CLOCK_SHORT = 14;

export const REGULATION_QUARTERS = 2;
export const FOUL_BONUS_LIMIT_DEFAULT = 5;
export const TIMEOUTS_FIRST_HALF_DEFAULT = 2;
export const TIMEOUTS_SECOND_HALF_DEFAULT = 3;
export const TIMEOUTS_OVERTIME_DEFAULT = 1;

export const QUARTER_MINUTES_DEFAULT = 7;
export const OVERTIME_MINUTES_DEFAULT = 5;

export const TEAM_NAMES_DEFAULT = { home: 'Home', away: 'Away' } as const;
export const TEAM_COLORS_DEFAULT = { home: '#38bdf8', away: '#f97316' } as const;

export type TeamSide = 'home' | 'away';
export type Possession = TeamSide | null;
export type Half = 'first' | 'second' | 'overtime';
export type Language = 'id' | 'en';

export type PlayEventType = 'score' | 'foul' | 'timeout' | 'period';

export type PlayEvent = {
  id: string;
  type: PlayEventType;
  timestamp: number;
  period: number;
  gameClock: number;
  team?: TeamSide;
  points?: number;
  value?: number;
  detail?: 'next' | 'previous';
};

export type TeamState = {
  score: number;
  fouls: number;
  timeouts: number;
};

export type TimeoutConfig = {
  first?: number;
  second?: number;
  overtime?: number;
};

export type TeamNames = { home: string; away: string };
export type TeamColors = { home: string; away: string };

export type KeymapAction =
  | 'toggleGameClock'
  | 'resetShotClock24'
  | 'resetShotClock14'
  | 'homeAddScore'
  | 'awayAddScore'
  | 'nextPeriod';

export type Keymap = Record<KeymapAction, string>;

export const DEFAULT_KEYMAP: Keymap = {
  toggleGameClock: ' ',
  resetShotClock24: 'r',
  resetShotClock14: 'e',
  homeAddScore: 'a',
  awayAddScore: 'l',
  nextPeriod: 'n',
};

export function normalizeKey(raw: string): string {
  if (raw === ' ' || raw === 'Spacebar') return ' ';
  if (raw.length === 1) return raw.toLowerCase();
  return raw;
}

export function formatKey(raw: string): string {
  if (!raw) return '—';
  if (raw === ' ') return 'Space';
  if (raw.length === 1) return raw.toUpperCase();
  return raw;
}

export function periodLabel(
  period: number,
  regulationQuarters: number = REGULATION_QUARTERS,
): string {
  return period <= regulationQuarters
    ? `Q${period}`
    : `OT${period - regulationQuarters}`;
}

export function halfOf(
  period: number,
  regulationQuarters: number = REGULATION_QUARTERS,
): Half {
  const firstHalfQuarters = Math.max(1, Math.floor(regulationQuarters / 2));
  if (period <= firstHalfQuarters) return 'first';
  if (period <= regulationQuarters) return 'second';
  return 'overtime';
}

const clamp = (value: number) => Math.max(0, value);
const clampInt = (value: number) => Math.max(0, Math.floor(value));

const MAX_PLAY_EVENTS = 500;
const MAX_UNDO_STEPS = 50;
let playEventSequence = 0;

const createPlayEventId = () => `${Date.now()}-${playEventSequence++}`;

const createTeam = (timeouts: number): TeamState => ({
  score: 0,
  fouls: 0,
  timeouts,
});

const updateTeam = (
  state: { home: TeamState; away: TeamState },
  team: TeamSide,
  patch: Partial<TeamState>,
): Partial<Pick<{ home: TeamState; away: TeamState }, TeamSide>> =>
  team === 'home'
    ? { home: { ...state.home, ...patch } }
    : { away: { ...state.away, ...patch } };

type UndoSnapshot = {
  home: TeamState;
  away: TeamState;
  possession: Possession;
  period: number;
  gameClock: number;
  shotClock: number;
  isGameClockRunning: boolean;
  isShotClockRunning: boolean;
  eventCount: number;
};

function snapshotState(state: GameStore): UndoSnapshot {
  return {
    home: state.home,
    away: state.away,
    possession: state.possession,
    period: state.period,
    gameClock: state.gameClock,
    shotClock: state.shotClock,
    isGameClockRunning: state.isGameClockRunning,
    isShotClockRunning: state.isShotClockRunning,
    eventCount: state.events.length,
  };
}

type EventInput = Pick<PlayEvent, 'type'> &
  Partial<Pick<PlayEvent, 'team' | 'points' | 'value' | 'detail'>> & {
    period?: number;
    gameClock?: number;
  };

function recordEvent(
  state: GameStore,
  input: EventInput,
): Pick<GameStore, 'events' | 'undoStack'> {
  const entry: PlayEvent = {
    id: createPlayEventId(),
    type: input.type,
    timestamp: Date.now(),
    period: input.period ?? state.period,
    gameClock: input.gameClock ?? state.gameClock,
    team: input.team,
    points: input.points,
    value: input.value,
    detail: input.detail,
  };

  return {
    events: [...state.events, entry].slice(-MAX_PLAY_EVENTS),
    undoStack: [...state.undoStack, snapshotState(state)].slice(-MAX_UNDO_STEPS),
  };
}

type GameStore = {
  gameClock: number;
  shotClock: number;
  isGameClockRunning: boolean;
  isShotClockRunning: boolean;
  syncShotClock: boolean;

  home: TeamState;
  away: TeamState;
  possession: Possession;
  period: number;
  foulBonusLimit: number;
  timeoutsFirstHalf: number;
  timeoutsSecondHalf: number;
  timeoutsOvertime: number;

  teamNames: TeamNames;
  teamColors: TeamColors;
  regulationQuarters: number;
  quarterMinutes: number;
  overtimeMinutes: number;
  keymap: Keymap;
  language: Language;

  events: PlayEvent[];
  undoStack: UndoSnapshot[];

  toggleGameClock: () => void;
  toggleShotClock: () => void;
  setSyncShotClock: (sync: boolean) => void;

  resetGameClock: (seconds?: number) => void;
  resetShotClock: (seconds?: number) => void;

  setGameClock: (seconds: number) => void;
  setShotClock: (seconds: number) => void;

  advance: (deltaSeconds: number) => void;

  addScore: (team: TeamSide, points: number) => void;
  correctScore: (team: TeamSide, points?: number) => void;

  addTeamFoul: (team: TeamSide) => void;
  removeTeamFoul: (team: TeamSide) => void;
  setTeamFouls: (team: TeamSide, fouls: number) => void;
  resetTeamFouls: () => void;

  useTimeout: (team: TeamSide) => void;
  restoreTimeout: (team: TeamSide) => void;
  setTimeouts: (team: TeamSide, timeouts: number) => void;
  setTimeoutsConfig: (config: TimeoutConfig) => void;

  setPossession: (possession: Possession) => void;
  togglePossession: () => void;

  nextPeriod: () => void;
  previousPeriod: () => void;
  setPeriod: (period: number) => void;

  setFoulBonusLimit: (limit: number) => void;

  setTeamName: (team: TeamSide, name: string) => void;
  setTeamColor: (team: TeamSide, color: string) => void;
  setRegulationQuarters: (quarters: number) => void;
  setQuarterMinutes: (minutes: number) => void;
  setOvertimeMinutes: (minutes: number) => void;
  setKeybinding: (action: KeymapAction, key: string) => void;
  resetKeybindings: () => void;
  setLanguage: (language: Language) => void;

  undoLastAction: () => void;
  clearEvents: () => void;

  resetGame: () => void;
};

type PersistedGameState = Pick<
  GameStore,
  | 'gameClock'
  | 'shotClock'
  | 'isGameClockRunning'
  | 'isShotClockRunning'
  | 'syncShotClock'
  | 'home'
  | 'away'
  | 'possession'
  | 'period'
  | 'foulBonusLimit'
  | 'timeoutsFirstHalf'
  | 'timeoutsSecondHalf'
  | 'timeoutsOvertime'
  | 'teamNames'
  | 'teamColors'
  | 'regulationQuarters'
  | 'quarterMinutes'
  | 'overtimeMinutes'
  | 'keymap'
  | 'language'
  | 'events'
>;

const PERSIST_KEY = 'basketball-official-store';
const WRITE_DELAY_MS = 400;

function isDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('mode') === 'display';
  } catch {
    return false;
  }
}

const pendingWrites = new Map<string, string>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flushPendingWrites() {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (typeof window === 'undefined') return;
  pendingWrites.forEach((value, key) => {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      console.warn('Gagal menyimpan state pertandingan.', error);
    }
  });
  pendingWrites.clear();
}

const throttledStorage: StateStorage = {
  getItem: (name) => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(name);
  },
  setItem: (name, value) => {
    if (typeof window === 'undefined') return;
    if (isDisplayMode()) return;
    pendingWrites.set(name, value);
    if (flushTimer === null) {
      flushTimer = setTimeout(flushPendingWrites, WRITE_DELAY_MS);
    }
  },
  removeItem: (name) => {
    pendingWrites.delete(name);
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(name);
  },
};

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPendingWrites);
  window.addEventListener('beforeunload', flushPendingWrites);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingWrites();
  });
}

export const useGameStore = create<GameStore>()(
  persist<GameStore, [], [], PersistedGameState>(
    (set) => ({
      gameClock: GAME_CLOCK_DEFAULT,
      shotClock: SHOT_CLOCK_LONG,
      isGameClockRunning: false,
      isShotClockRunning: false,
      syncShotClock: true,

      home: createTeam(TIMEOUTS_FIRST_HALF_DEFAULT),
      away: createTeam(TIMEOUTS_FIRST_HALF_DEFAULT),
      possession: 'home',
      period: 1,
      foulBonusLimit: FOUL_BONUS_LIMIT_DEFAULT,
      timeoutsFirstHalf: TIMEOUTS_FIRST_HALF_DEFAULT,
      timeoutsSecondHalf: TIMEOUTS_SECOND_HALF_DEFAULT,
      timeoutsOvertime: TIMEOUTS_OVERTIME_DEFAULT,

      teamNames: { ...TEAM_NAMES_DEFAULT },
      teamColors: { ...TEAM_COLORS_DEFAULT },
      regulationQuarters: REGULATION_QUARTERS,
      quarterMinutes: QUARTER_MINUTES_DEFAULT,
      overtimeMinutes: OVERTIME_MINUTES_DEFAULT,
      keymap: { ...DEFAULT_KEYMAP },
      language: 'id',

      events: [],
      undoStack: [],

      toggleGameClock: () =>
        set((state) => {
          if (state.gameClock <= 0) return state;
          return { isGameClockRunning: !state.isGameClockRunning };
        }),

      toggleShotClock: () =>
        set((state) => {
          if (state.shotClock <= 0) return state;
          return { isShotClockRunning: !state.isShotClockRunning };
        }),

      setSyncShotClock: (sync) => set({ syncShotClock: sync }),

      resetGameClock: (seconds = GAME_CLOCK_DEFAULT) =>
        set({ gameClock: clamp(seconds) }),

      resetShotClock: (seconds = SHOT_CLOCK_LONG) =>
        set({ shotClock: clamp(seconds) }),

      setGameClock: (seconds) => set({ gameClock: clamp(seconds) }),

      setShotClock: (seconds) => set({ shotClock: clamp(seconds) }),

      advance: (deltaSeconds) =>
        set((state) => {
          const delta = Math.max(0, deltaSeconds);
          let gameClock = state.gameClock;
          let shotClock = state.shotClock;
          let isGameClockRunning = state.isGameClockRunning;
          let isShotClockRunning = state.isShotClockRunning;

          if (isGameClockRunning) {
            gameClock = Math.max(0, gameClock - delta);
            if (gameClock === 0) isGameClockRunning = false;
          }

          const shotClockActive = state.syncShotClock
            ? isGameClockRunning
            : isShotClockRunning;

          if (shotClockActive && shotClock > 0) {
            shotClock = Math.max(0, shotClock - delta);
            if (shotClock === 0 && !state.syncShotClock) {
              isShotClockRunning = false;
            }
          }

          return { gameClock, shotClock, isGameClockRunning, isShotClockRunning };
        }),

      addScore: (team, points) =>
        set((state) => {
          const nextScore = clamp(state[team].score + points);
          const delta = nextScore - state[team].score;
          if (delta === 0) return state;
          return {
            ...updateTeam(state, team, { score: nextScore }),
            ...recordEvent(state, { type: 'score', team, points: delta }),
          };
        }),

      correctScore: (team, points = 1) =>
        set((state) => {
          const nextScore = clamp(state[team].score - points);
          const delta = nextScore - state[team].score;
          if (delta === 0) return state;
          return {
            ...updateTeam(state, team, { score: nextScore }),
            ...recordEvent(state, { type: 'score', team, points: delta }),
          };
        }),

      addTeamFoul: (team) =>
        set((state) => {
          const fouls = state[team].fouls + 1;
          return {
            ...updateTeam(state, team, { fouls }),
            ...recordEvent(state, { type: 'foul', team, value: fouls }),
          };
        }),

      removeTeamFoul: (team) =>
        set((state) => {
          const fouls = clampInt(state[team].fouls - 1);
          if (fouls === state[team].fouls) return state;
          return {
            ...updateTeam(state, team, { fouls }),
            ...recordEvent(state, { type: 'foul', team, value: fouls }),
          };
        }),

      setTeamFouls: (team, fouls) =>
        set((state) => updateTeam(state, team, { fouls: clampInt(fouls) })),

      resetTeamFouls: () =>
        set((state) => ({
          home: { ...state.home, fouls: 0 },
          away: { ...state.away, fouls: 0 },
        })),

      useTimeout: (team) =>
        set((state) => {
          if (state[team].timeouts <= 0) return state;
          const timeouts = state[team].timeouts - 1;
          return {
            ...updateTeam(state, team, { timeouts }),
            ...recordEvent(state, { type: 'timeout', team, value: timeouts }),
          };
        }),

      restoreTimeout: (team) =>
        set((state) => {
          const timeouts = state[team].timeouts + 1;
          return {
            ...updateTeam(state, team, { timeouts }),
            ...recordEvent(state, { type: 'timeout', team, value: timeouts }),
          };
        }),

      setTimeouts: (team, timeouts) =>
        set((state) => updateTeam(state, team, { timeouts: clampInt(timeouts) })),

      setTimeoutsConfig: (config) =>
        set((state) => {
          const timeoutsFirstHalf = clampInt(
            config.first ?? state.timeoutsFirstHalf,
          );
          const timeoutsSecondHalf = clampInt(
            config.second ?? state.timeoutsSecondHalf,
          );
          const timeoutsOvertime = clampInt(
            config.overtime ?? state.timeoutsOvertime,
          );

          const half = halfOf(state.period, state.regulationQuarters);
          const allocation =
            half === 'first'
              ? timeoutsFirstHalf
              : half === 'second'
                ? timeoutsSecondHalf
                : timeoutsOvertime;

          const appliesToCurrentHalf =
            (half === 'first' && config.first !== undefined) ||
            (half === 'second' && config.second !== undefined) ||
            (half === 'overtime' && config.overtime !== undefined);

          return {
            timeoutsFirstHalf,
            timeoutsSecondHalf,
            timeoutsOvertime,
            ...(appliesToCurrentHalf
              ? {
                  home: { ...state.home, timeouts: allocation },
                  away: { ...state.away, timeouts: allocation },
                }
              : {}),
          };
        }),

      setPossession: (possession) => set({ possession }),

      togglePossession: () =>
        set((state) => ({
          possession: state.possession === 'home' ? 'away' : 'home',
        })),

      nextPeriod: () =>
        set((state) => {
          const period = state.period + 1;
          const previousHalf = halfOf(state.period, state.regulationQuarters);
          const currentHalf = halfOf(period, state.regulationQuarters);
          const resetFouls = period <= state.regulationQuarters;
          const refillTimeouts =
            currentHalf !== previousHalf ||
            period > state.regulationQuarters;

          const allocation =
            currentHalf === 'first'
              ? state.timeoutsFirstHalf
              : currentHalf === 'second'
                ? state.timeoutsSecondHalf
                : state.timeoutsOvertime;

          const isOvertime = period > state.regulationQuarters;
          const durationSeconds =
            (isOvertime ? state.overtimeMinutes : state.quarterMinutes) * 60;

          return {
            period,
            gameClock: durationSeconds,
            shotClock: SHOT_CLOCK_LONG,
            isGameClockRunning: false,
            isShotClockRunning: false,
            home: {
              ...state.home,
              fouls: resetFouls ? 0 : state.home.fouls,
              timeouts: refillTimeouts ? allocation : state.home.timeouts,
            },
            away: {
              ...state.away,
              fouls: resetFouls ? 0 : state.away.fouls,
              timeouts: refillTimeouts ? allocation : state.away.timeouts,
            },
            ...recordEvent(state, {
              type: 'period',
              detail: 'next',
              period,
              gameClock: durationSeconds,
            }),
          };
        }),

      previousPeriod: () =>
        set((state) => {
          if (state.period <= 1) return state;
          const period = state.period - 1;
          return {
            period,
            ...recordEvent(state, { type: 'period', detail: 'previous', period }),
          };
        }),

      setPeriod: (period) => set({ period: Math.max(1, Math.floor(period)) }),

      setFoulBonusLimit: (limit) =>
        set({ foulBonusLimit: Math.max(1, Math.floor(limit)) }),

      setTeamName: (team, name) =>
        set((state) => ({
          teamNames: { ...state.teamNames, [team]: name },
        })),

      setTeamColor: (team, color) =>
        set((state) => ({
          teamColors: { ...state.teamColors, [team]: color },
        })),

      setRegulationQuarters: (quarters) =>
        set((state) => {
          const regulationQuarters = Math.max(
            1,
            Math.floor(quarters) <= 2 ? 2 : 4,
          );
          return {
            regulationQuarters,
            period: Math.min(state.period, regulationQuarters),
          };
        }),

      setQuarterMinutes: (minutes) =>
        set((state) => {
          const quarterMinutes = Math.max(1, Math.floor(minutes));
          return {
            quarterMinutes,
            ...(state.period <= state.regulationQuarters
              ? {
                  gameClock: quarterMinutes * 60,
                  isGameClockRunning: false,
                }
              : {}),
          };
        }),

      setOvertimeMinutes: (minutes) =>
        set((state) => {
          const overtimeMinutes = Math.max(1, Math.floor(minutes));
          return {
            overtimeMinutes,
            ...(state.period > state.regulationQuarters
              ? {
                  gameClock: overtimeMinutes * 60,
                  isGameClockRunning: false,
                }
              : {}),
          };
        }),

      setKeybinding: (action, key) =>
        set((state) => {
          const normalized = normalizeKey(key);
          const keymap = { ...state.keymap };
          if (normalized) {
            (Object.keys(keymap) as KeymapAction[]).forEach((other) => {
              if (other !== action && keymap[other] === normalized) {
                keymap[other] = '';
              }
            });
          }
          keymap[action] = normalized;
          return { keymap };
        }),

      resetKeybindings: () => set({ keymap: { ...DEFAULT_KEYMAP } }),

      setLanguage: (language) => set({ language }),

      undoLastAction: () =>
        set((state) => {
          const snapshot = state.undoStack[state.undoStack.length - 1];
          if (!snapshot) return state;
          return {
            home: snapshot.home,
            away: snapshot.away,
            possession: snapshot.possession,
            period: snapshot.period,
            gameClock: snapshot.gameClock,
            shotClock: snapshot.shotClock,
            isGameClockRunning: snapshot.isGameClockRunning,
            isShotClockRunning: snapshot.isShotClockRunning,
            events: state.events.slice(0, snapshot.eventCount),
            undoStack: state.undoStack.slice(0, -1),
          };
        }),

      clearEvents: () => set({ events: [], undoStack: [] }),

      resetGame: () =>
        set((state) => ({
          gameClock: QUARTER_MINUTES_DEFAULT * 60,
          shotClock: SHOT_CLOCK_LONG,
          isGameClockRunning: false,
          isShotClockRunning: false,
          home: createTeam(state.timeoutsFirstHalf),
          away: createTeam(state.timeoutsFirstHalf),
          possession: 'home',
          period: 1,
          regulationQuarters: REGULATION_QUARTERS,
          quarterMinutes: QUARTER_MINUTES_DEFAULT,
          events: [],
          undoStack: [],
        })),
    }),
    {
      name: PERSIST_KEY,
      version: 2,
      storage: createJSONStorage<PersistedGameState>(() => throttledStorage),
      migrate: (persistedState, version) => {
        const state = persistedState as Partial<PersistedGameState>;
        if (version < 2) {
          if (state.regulationQuarters === 4) {
            state.regulationQuarters = REGULATION_QUARTERS;
            state.period = Math.min(state.period ?? 1, REGULATION_QUARTERS);
          }
          if (state.quarterMinutes === 10) {
            state.quarterMinutes = QUARTER_MINUTES_DEFAULT;
            if (state.gameClock === 10 * 60) {
              state.gameClock = QUARTER_MINUTES_DEFAULT * 60;
            }
          }
        }
        return state as PersistedGameState;
      },
      partialize: (state): PersistedGameState => ({
        gameClock: state.gameClock,
        shotClock: state.shotClock,
        isGameClockRunning: state.isGameClockRunning,
        isShotClockRunning: state.isShotClockRunning,
        syncShotClock: state.syncShotClock,
        home: state.home,
        away: state.away,
        possession: state.possession,
        period: state.period,
        foulBonusLimit: state.foulBonusLimit,
        timeoutsFirstHalf: state.timeoutsFirstHalf,
        timeoutsSecondHalf: state.timeoutsSecondHalf,
        timeoutsOvertime: state.timeoutsOvertime,
        teamNames: state.teamNames,
        teamColors: state.teamColors,
        regulationQuarters: state.regulationQuarters,
        quarterMinutes: state.quarterMinutes,
        overtimeMinutes: state.overtimeMinutes,
        keymap: state.keymap,
        language: state.language,
        events: state.events,
      }),
    },
  ),
);
