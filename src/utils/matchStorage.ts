import type {
  PlayEvent,
  TeamColors,
  TeamNames,
  TeamState,
} from '../store/gameStore';

export type MatchRecord = {
  id: string;
  savedAt: string;
  teamNames: TeamNames;
  teamColors: TeamColors;
  home: TeamState;
  away: TeamState;
  period: number;
  regulationQuarters: number;
  quarterMinutes: number;
  overtimeMinutes: number;
  foulBonusLimit: number;
  events: PlayEvent[];
};

const STORAGE_KEY = 'basketball-match-history';

export function createMatchId(): string {
  return `match-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function listMatches(): MatchRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MatchRecord[]) : [];
  } catch (error) {
    console.warn('Gagal membaca riwayat pertandingan.', error);
    return [];
  }
}

function persist(records: MatchRecord[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch (error) {
    console.warn('Gagal menyimpan riwayat pertandingan.', error);
  }
}

export function saveMatch(record: MatchRecord): MatchRecord[] {
  const records = [record, ...listMatches()];
  persist(records);
  return records;
}

export function deleteMatch(id: string): MatchRecord[] {
  const records = listMatches().filter((record) => record.id !== id);
  persist(records);
  return records;
}

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'pertandingan'
  );
}

export function downloadJson(data: unknown, filename: string) {
  if (typeof window === 'undefined') return;
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
