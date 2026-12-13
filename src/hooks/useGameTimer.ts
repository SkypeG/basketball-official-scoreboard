import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore';

const TENTHS_THRESHOLD = 60;

export function formatGameClock(seconds: number): string {
  const safe = Math.max(0, seconds);

  if (safe < TENTHS_THRESHOLD) {
    const tenths = Math.floor(safe * 10) / 10;
    return tenths.toFixed(1);
  }

  const total = Math.ceil(safe);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

export function formatShotClock(seconds: number): string {
  const safe = Math.max(0, seconds);

  if (safe < TENTHS_THRESHOLD) {
    const tenths = Math.floor(safe * 10) / 10;
    return tenths.toFixed(1);
  }

  return Math.ceil(safe).toString();
}

export function useGameTimer() {
  const gameClock = useGameStore((state) => state.gameClock);
  const shotClock = useGameStore((state) => state.shotClock);
  const isGameClockRunning = useGameStore((state) => state.isGameClockRunning);
  const isShotClockRunning = useGameStore((state) => state.isShotClockRunning);
  const syncShotClock = useGameStore((state) => state.syncShotClock);

  const toggleGameClock = useGameStore((state) => state.toggleGameClock);
  const toggleShotClock = useGameStore((state) => state.toggleShotClock);
  const setSyncShotClock = useGameStore((state) => state.setSyncShotClock);
  const resetGameClock = useGameStore((state) => state.resetGameClock);
  const resetShotClock = useGameStore((state) => state.resetShotClock);

  const rafRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number | null>(null);

  useEffect(() => {
    const shotClockActive = syncShotClock
      ? isGameClockRunning
      : isShotClockRunning;
    const active = isGameClockRunning || shotClockActive;

    if (!active) {
      lastTimestampRef.current = null;
      return;
    }

    const step = (timestamp: number) => {
      if (lastTimestampRef.current === null) {
        lastTimestampRef.current = timestamp;
      }

      const delta = (timestamp - lastTimestampRef.current) / 1000;
      lastTimestampRef.current = timestamp;

      if (delta > 0) {
        useGameStore.getState().advance(delta);
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = null;
      lastTimestampRef.current = null;
    };
  }, [isGameClockRunning, isShotClockRunning, syncShotClock]);

  return {
    gameClock,
    shotClock,
    gameClockDisplay: formatGameClock(gameClock),
    shotClockDisplay: formatShotClock(shotClock),
    isGameClockRunning,
    isShotClockRunning,
    syncShotClock,
    toggleGameClock,
    toggleShotClock,
    setSyncShotClock,
    resetGameClock,
    resetShotClock,
  };
}
