import { useCallback } from 'react';
import { useGameStore } from '../store/gameStore';
import type { Language } from '../store/gameStore';

type Entry = { id: string; en: string };

export const translations = {
  appTitle: {
    id: 'Papan Skor & Soundboard Basket',
    en: 'Basketball Scoreboard & Soundboard',
  },
  milestone: {
    id: 'Milestone 9 — Finalisasi PWA & Wake Lock',
    en: 'Milestone 9 — PWA & Wake Lock Finalization',
  },
  wakeLockActive: {
    id: 'Layar tetap aktif',
    en: 'Screen kept awake',
  },
  homeZone: { id: 'Tim Tuan Rumah (Home)', en: 'Home Team' },
  centerZone: { id: 'Pusat — Timer & Quarter', en: 'Center — Timer & Quarter' },
  awayZone: { id: 'Tim Tamu (Away)', en: 'Away Team' },
  soundboardZone: { id: 'Soundboard', en: 'Soundboard' },
  matchControls: { id: 'Kontrol Pertandingan', en: 'Match Controls' },

  gameClock: { id: 'Jam Pertandingan', en: 'Game Clock' },
  shotClock: { id: 'Shot Clock', en: 'Shot Clock' },
  auto: { id: 'Auto', en: 'Auto' },
  manual: { id: 'Manual', en: 'Manual' },
  quarter: { id: 'Quarter', en: 'Quarter' },
  possession: { id: 'Possession', en: 'Possession' },
  left: { id: 'Kiri', en: 'Left' },
  right: { id: 'Kanan', en: 'Right' },
  ball: { id: 'BALL', en: 'BALL' },

  start: { id: 'Start', en: 'Start' },
  pause: { id: 'Pause', en: 'Pause' },
  resetGameClock: { id: 'Reset Jam', en: 'Reset Clock' },
  sync: { id: 'Sync', en: 'Sync' },
  on: { id: 'On', en: 'On' },
  off: { id: 'Off', en: 'Off' },
  startSC: { id: 'Start SC', en: 'Start SC' },
  pauseSC: { id: 'Pause SC', en: 'Pause SC' },
  reset24: { id: 'Reset 24', en: 'Reset 24' },
  reset14: { id: 'Reset 14', en: 'Reset 14' },
  previousQuarter: { id: 'Quarter Sebelumnya', en: 'Previous Quarter' },
  nextQuarter: { id: 'Quarter Berikutnya / OT', en: 'Next Quarter / OT' },

  firstHalf: { id: 'Babak 1', en: '1st Half' },
  secondHalf: { id: 'Babak 2', en: '2nd Half' },
  overtime: { id: 'Overtime', en: 'Overtime' },

  teamFoul: { id: 'Foul Tim', en: 'Team Foul' },
  bonusPenalty: { id: 'BONUS / PENALTI', en: 'BONUS / PENALTY' },
  bonus: { id: 'BONUS', en: 'BONUS' },
  foulLimit: { id: 'Limit {limit}', en: 'Limit {limit}' },
  foulAdd: { id: 'Foul +', en: 'Foul +' },
  timeout: { id: 'Timeout', en: 'Timeout' },
  use: { id: 'Pakai', en: 'Use' },
  resetFoul: { id: 'Reset Foul', en: 'Reset Fouls' },
  resetGame: { id: 'Reset Pertandingan', en: 'Reset Game' },

  manageSounds: { id: 'Kelola Suara', en: 'Manage Sounds' },
  autoCue: { id: 'Auto Cue', en: 'Auto Cue' },
  autoScoreSound: { id: 'Auto Skor', en: 'Auto Score' },
  stopAllAudio: { id: '■ Stop Semua Audio', en: '■ Stop All Audio' },
  smartTriggerOn: {
    id: 'Smart Trigger aktif — Organ / Defense disorot. Tekan atau nyalakan Auto Cue.',
    en: 'Smart Trigger active — Organ / Defense highlighted. Tap or enable Auto Cue.',
  },
  smartTriggerOff: {
    id: 'Ketuk tombol untuk memutar suara (bisa bertumpuk). Shortcut keyboard tersedia untuk suara kustom.',
    en: 'Tap a button to play a sound (layering allowed). Keyboard shortcuts are available for custom sounds.',
  },

  settings: { id: 'Pengaturan', en: 'Settings' },
  settingsTitle: { id: 'Pengaturan Pertandingan', en: 'Match Settings' },
  settingsSubtitle: {
    id: 'Semua perubahan tersimpan otomatis di perangkat ini.',
    en: 'All changes are saved automatically on this device.',
  },
  teamNames: { id: 'Nama Tim', en: 'Team Names' },
  teamHome: { id: 'Home', en: 'Home' },
  teamAway: { id: 'Away', en: 'Away' },
  jerseyColors: { id: 'Warna Jersey', en: 'Jersey Colors' },
  quarterCount: { id: 'Jumlah Quarter', en: 'Number of Quarters' },
  quarterMinutes: { id: 'Durasi Quarter (menit)', en: 'Quarter Duration (min)' },
  overtimeMinutes: { id: 'Durasi OT (menit)', en: 'OT Duration (min)' },
  foulBonusLimit: { id: 'Batas Foul Bonus', en: 'Foul Bonus Limit' },
  quartersOption: { id: '{count} Quarter', en: '{count} Quarters' },
  keymap: { id: 'Keymap / Shortcut Keyboard', en: 'Keymap / Keyboard Shortcuts' },
  keymapHint: {
    id: 'Klik kolom lalu tekan tombol untuk mengubah shortcut. Tekan Esc untuk membatalkan.',
    en: 'Click a field then press a key to change the shortcut. Press Esc to cancel.',
  },
  resetKeybindings: { id: 'Reset Shortcut', en: 'Reset Shortcuts' },
  close: { id: 'Tutup', en: 'Close' },
  pressKey: { id: 'Tekan tombol…', en: 'Press a key…' },

  keyToggleGameClock: { id: 'Start / Pause Timer', en: 'Start / Pause Timer' },
  keyReset24: { id: 'Reset Shot Clock 24', en: 'Reset Shot Clock 24' },
  keyReset14: { id: 'Reset Shot Clock 14', en: 'Reset Shot Clock 14' },
  keyHomeScore: { id: 'Tambah Skor Home +1', en: 'Add Home Score +1' },
  keyAwayScore: { id: 'Tambah Skor Away +1', en: 'Add Away Score +1' },
  keyNextPeriod: { id: 'Quarter Berikutnya', en: 'Next Quarter' },

  history: { id: 'Riwayat', en: 'History' },
  historyTitle: {
    id: 'Riwayat & Laporan Pertandingan',
    en: 'Match History & Report',
  },
  historySubtitle: {
    id: 'Simpan hasil, ekspor JSON, atau cetak berita acara.',
    en: 'Save results, export JSON, or print the match report.',
  },
  saveToHistory: { id: 'Simpan ke Riwayat', en: 'Save to History' },
  exportJson: { id: 'Ekspor JSON', en: 'Export JSON' },
  printReport: { id: 'Cetak / PDF', en: 'Print / PDF' },
  savedMatches: { id: 'Pertandingan Tersimpan', en: 'Saved Matches' },
  noSavedMatches: {
    id: 'Belum ada pertandingan tersimpan.',
    en: 'No saved matches yet.',
  },
  currentMatch: { id: 'Pertandingan Saat Ini', en: 'Current Match' },
  showCurrentMatch: {
    id: 'Lihat Pertandingan Saat Ini',
    en: 'View Current Match',
  },
  deleteMatch: { id: 'Hapus', en: 'Delete' },
  matchSaved: {
    id: 'Hasil pertandingan berhasil disimpan.',
    en: 'Match result saved successfully.',
  },
  reportTitle: { id: 'Berita Acara Pertandingan', en: 'Match Report' },
  reportSubtitle: {
    id: 'Dokumen resmi panitia pertandingan basket',
    en: 'Official basketball match document',
  },
  finalScore: { id: 'Skor Akhir', en: 'Final Score' },
  teamStats: { id: 'Statistik Tim', en: 'Team Stats' },
  periodScores: { id: 'Skor per Babak', en: 'Score by Period' },
  playByPlay: { id: 'Play-by-Play', en: 'Play-by-Play' },
  eventLog: { id: 'Event Log / Play-by-Play', en: 'Event Log / Play-by-Play' },
  eventLogEmpty: {
    id: 'Belum ada kejadian tercatat.',
    en: 'No events recorded yet.',
  },
  undo: { id: 'Undo', en: 'Undo' },
  undoEmpty: {
    id: 'Tidak ada aksi untuk dibatalkan.',
    en: 'No action to undo.',
  },
  clearEvents: { id: 'Hapus Log', en: 'Clear Log' },
  eventsCount: { id: '{count} kejadian', en: '{count} events' },
  savedAt: { id: 'Disimpan {time}', en: 'Saved {time}' },
  eventScore: { id: '{team} {points}', en: '{team} {points}' },
  eventFoul: { id: '{team} — Foul ke-{value}', en: '{team} — Foul #{value}' },
  eventTimeout: {
    id: '{team} — Timeout (sisa {value})',
    en: '{team} — Timeout ({value} left)',
  },
  eventPeriodNext: { id: 'Pindah ke {period}', en: 'Advance to {period}' },
  eventPeriodPrevious: { id: 'Kembali ke {period}', en: 'Back to {period}' },
  scoreLabel: { id: 'Skor', en: 'Score' },
  foulsLabel: { id: 'Foul', en: 'Fouls' },
  timeoutsLabel: { id: 'Timeout', en: 'Timeouts' },
  generatedAt: { id: 'Dibuat {time}', en: 'Generated {time}' },
  printHint: {
    id: 'Gunakan Cetak → Simpan sebagai PDF untuk berkas digital.',
    en: 'Use Print → Save as PDF for a digital file.',
  },
  signatureOfficial: { id: 'Wasit / Panitia', en: 'Referee / Official' },
  signatureTeam: { id: 'Perwakilan Tim', en: 'Team Representative' },

  language: { id: 'Bahasa', en: 'Language' },

  displaySync: {
    id: 'Buka Display / QR Sync',
    en: 'Open Display / QR Sync',
  },
  displaySyncTitle: {
    id: 'Sinkronisasi Layar Display',
    en: 'Display Screen Sync',
  },
  displaySyncSubtitle: {
    id: 'Tampilkan skor ke proyektor atau perangkat lain secara real-time.',
    en: 'Show the score on a projector or another device in real-time.',
  },
  displayLink: { id: 'Link Display', en: 'Display Link' },
  roomCode: { id: 'Kode Room P2P', en: 'P2P Room Code' },
  copyLink: { id: 'Salin Link', en: 'Copy Link' },
  copied: { id: 'Tersalin!', en: 'Copied!' },
  openDisplay: { id: 'Buka Display', en: 'Open Display' },
  scanHint: {
    id: 'Pindai QR dengan laptop proyektor / perangkat lain yang terhubung internet.',
    en: 'Scan the QR with the projector laptop / another device connected to the internet.',
  },
  sameDeviceHint: {
    id: 'Satu perangkat: tombol Buka Display memakai BroadcastChannel (Extended Display).',
    en: 'Same device: the Open Display button uses BroadcastChannel (Extended Display).',
  },
  p2pHint: {
    id: 'Lintas perangkat: koneksi P2P WebRTC (PeerJS) langsung, otomatis reconnect, tanpa server sendiri — berjalan di Vercel.',
    en: 'Cross-device: direct P2P WebRTC (PeerJS), auto-reconnect, no self-hosted server — runs on Vercel.',
  },
  p2pRoomHint: {
    id: 'Pastikan operator dan display tetap online. Skor, timer, shot clock, foul, dan quarter tersinkron instan.',
    en: 'Keep both operator and display online. Score, timer, shot clock, fouls, and quarter sync instantly.',
  },
  remoteTitle: {
    id: 'Remote HP — Soundboard & Skor',
    en: 'Phone Remote — Soundboard & Score',
  },
  remoteSubtitle: {
    id: 'Kontrol skor, foul, timeout & suara dari HP. Audio diputar di tablet operator.',
    en: 'Control score, fouls, timeouts & sounds from your phone. Audio plays on the operator tablet.',
  },
  remoteLink: { id: 'Link Remote HP', en: 'Phone Remote Link' },
  remoteScanHint: {
    id: 'Pindai QR ini dengan HP untuk membuka remote control.',
    en: 'Scan this QR with your phone to open the remote control.',
  },
  remoteOpen: { id: 'Buka Remote HP', en: 'Open Phone Remote' },
  remoteScoreBoard: { id: 'Papan Skor', en: 'Scoreboard' },
  remoteClockControls: { id: 'Timer & Shot Clock', en: 'Timer & Shot Clock' },
  remoteSoundboard: { id: 'Soundboard', en: 'Soundboard' },
  remoteSoundboardHint: {
    id: 'Suara diputar di tablet operator, menyatu dengan Spotify.',
    en: 'Sounds play on the operator tablet, blended with Spotify.',
  },
  remoteAutoScore: { id: 'Auto Skor', en: 'Auto Score' },
  remoteWaiting: {
    id: 'Menunggu tablet operator…',
    en: 'Waiting for the operator tablet…',
  },
  displayStatus: { id: 'Status:', en: 'Status:' },
  live: { id: 'LIVE', en: 'LIVE' },
  waitingOperator: {
    id: 'Menunggu operator…',
    en: 'Waiting for operator…',
  },
  connecting: { id: 'Menghubungkan…', en: 'Connecting…' },
} satisfies Record<string, Entry>;

export type TranslationKey = keyof typeof translations;

export function t(
  key: TranslationKey,
  language: Language,
  params?: Record<string, string | number>,
): string {
  const entry = translations[key];
  let text = entry ? entry[language] : key;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${name}\\}`, 'g'), String(value));
    }
  }
  return text;
}

export function useTranslation() {
  const language = useGameStore((state) => state.language);
  const setLanguage = useGameStore((state) => state.setLanguage);

  const translate = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      t(key, language, params),
    [language],
  );

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'id' ? 'en' : 'id');
  }, [language, setLanguage]);

  return { t: translate, language, setLanguage, toggleLanguage };
}
