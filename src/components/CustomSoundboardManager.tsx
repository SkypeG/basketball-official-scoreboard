import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { SOUND_LABELS, SOUND_NAMES, audioEngine } from '../utils/audioEngine';
import type { SoundName } from '../utils/audioEngine';
import {
  DEFAULT_SOUND_COLOR,
  MAX_AUDIO_BYTES,
  SOUND_COLOR_OPTIONS,
  clearBuiltinSoundOverride,
  deleteCustomSound,
  isAcceptedAudioFile,
  saveBuiltinSound,
  saveCustomSound,
  setBuiltinSoundHidden,
  soundColorSwatch,
  updateCustomSound,
} from '../utils/soundStorage';
import type {
  BuiltinSound,
  CustomSound,
  SoundColor,
  StoredBuiltinSound,
  StoredCustomSound,
} from '../utils/soundStorage';

const SHORTCUT_PATTERN = /^[a-z0-9]$/;

function makeId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `sound-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CustomSoundboardManager({
  sounds,
  builtinSounds,
  onClose,
  onChanged,
}: {
  sounds: CustomSound[];
  builtinSounds: BuiltinSound[];
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const [label, setLabel] = useState('');
  const [color, setColor] = useState<SoundColor>(DEFAULT_SOUND_COLOR);
  const [shortcut, setShortcut] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const builtinFileInputRefs = useRef<Map<SoundName, HTMLInputElement>>(new Map());

  const resetForm = () => {
    setLabel('');
    setColor(DEFAULT_SOUND_COLOR);
    setShortcut('');
    setFile(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedLabel = label.trim();
    const trimmedShortcut = shortcut.trim().toLowerCase();

    if (!file) {
      setError('Pilih file audio (.mp3, .wav, atau .ogg) terlebih dahulu.');
      return;
    }
    if (!isAcceptedAudioFile(file)) {
      setError(
        `File harus .mp3, .wav, atau .ogg dan maksimal ${formatSize(MAX_AUDIO_BYTES)}.`,
      );
      return;
    }
    if (!trimmedLabel) {
      setError('Label suara tidak boleh kosong.');
      return;
    }
    if (!SHORTCUT_PATTERN.test(trimmedShortcut)) {
      setError('Shortcut harus satu karakter huruf atau angka (0–9, A–Z).');
      return;
    }
    if (sounds.some((sound) => sound.shortcut === trimmedShortcut)) {
      setError(`Shortcut "${trimmedShortcut.toUpperCase()}" sudah dipakai.`);
      return;
    }

    setBusy(true);
    try {
      const stored: StoredCustomSound = {
        id: makeId(),
        label: trimmedLabel,
        fileName: file.name,
        mimeType: file.type || 'audio/mpeg',
        color,
        shortcut: trimmedShortcut,
        hidden: false,
        createdAt: Date.now(),
        blob: file,
      };
      await saveCustomSound(stored);
      await audioEngine.preloadCustomSound(stored);
      resetForm();
      await onChanged();
    } catch (cause) {
      console.error(cause);
      setError('Gagal menyimpan suara ke IndexedDB. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const toggleHidden = async (sound: CustomSound) => {
    setBusy(true);
    try {
      await updateCustomSound(sound.id, { hidden: !sound.hidden });
      await onChanged();
    } catch (cause) {
      console.error(cause);
      setError('Gagal mengubah visibilitas tombol.');
    } finally {
      setBusy(false);
    }
  };

  const removeSound = async (sound: CustomSound) => {
    if (!window.confirm(`Hapus suara "${sound.label}" secara permanen?`)) {
      return;
    }
    setBusy(true);
    try {
      await deleteCustomSound(sound.id);
      audioEngine.forgetCustomSound(sound.id);
      await onChanged();
    } catch (cause) {
      console.error(cause);
      setError('Gagal menghapus suara.');
    } finally {
      setBusy(false);
    }
  };

  const replaceBuiltinSound = async (
    name: SoundName,
    file: File | null,
    inputEl?: HTMLInputElement | null,
  ) => {
    if (!file) return;
    setError(null);
    if (!isAcceptedAudioFile(file)) {
      setError(
        `File harus .mp3, .wav, .ogg, .m4a, .aac, atau .webm dan maksimal ${formatSize(MAX_AUDIO_BYTES)}.`,
      );
      return;
    }

    const existing = builtinSounds.find((sound) => sound.name === name);
    const record: StoredBuiltinSound = {
      name,
      fileName: file.name,
      mimeType: file.type || 'audio/mpeg',
      hidden: existing?.hidden ?? false,
      updatedAt: Date.now(),
      blob: file,
    };

    setBusy(true);
    audioEngine.unlock();
    audioEngine.forgetBuiltinSound(name);
    try {
      await saveBuiltinSound(record);
      try {
        await audioEngine.preloadBuiltinSound(record);
      } catch (preloadErr) {
        console.warn('Preload gagal (akan dicoba saat diputar):', preloadErr);
      }
      await onChanged();
    } catch (cause) {
      console.error(cause);
      const msg = cause instanceof Error ? cause.message : String(cause);
      setError(
        `Gagal mengganti suara "${SOUND_LABELS[name]}": ${msg}`,
      );
    } finally {
      setBusy(false);
      if (inputEl) inputEl.value = '';
    }
  };

  const resetBuiltinSound = async (name: SoundName) => {
    if (
      !window.confirm(
        `Kembalikan "${SOUND_LABELS[name]}" ke suara sintesis bawaan?`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await clearBuiltinSoundOverride(name);
      audioEngine.forgetBuiltinSound(name);
      await onChanged();
    } catch (cause) {
      console.error(cause);
      setError('Gagal mengembalikan suara bawaan.');
    } finally {
      setBusy(false);
    }
  };

  const toggleBuiltinHidden = async (name: SoundName, hidden: boolean) => {
    setBusy(true);
    try {
      await setBuiltinSoundHidden(name, hidden);
      await onChanged();
    } catch (cause) {
      console.error(cause);
      setError('Gagal mengubah visibilitas suara bawaan.');
    } finally {
      setBusy(false);
    }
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
        aria-label="Custom Soundboard Manager"
      >
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-sm font-bold uppercase tracking-widest text-slate-200">
              Custom Soundboard Manager
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              File disimpan permanen di IndexedDB dan dipra-decode untuk latensi nol.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[2.25rem] shrink-0 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100"
          >
            Tutup
          </button>
        </header>

        <div className="flex flex-col gap-4 p-5">
          <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                Sound Bawaan
              </h3>
              <span className="rounded-full bg-slate-800 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Bisa diganti / disembunyikan
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Ganti buzzer bawaan dengan file sendiri (misalnya suara buzzer NBA).
              Suara pengganti tetap dipakai otomatis saat timer dimulai, game clock
              habis, dan shot clock habis. Menyembunyikan tombol tidak mematikan
              pemicu otomatis.
            </p>

            <ul className="flex flex-col gap-2">
              {SOUND_NAMES.map((name) => {
                const meta = builtinSounds.find((sound) => sound.name === name);
                const hasCustom = meta?.hasCustom ?? false;
                const hidden = meta?.hidden ?? false;
                return (
                  <li
                    key={name}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 ${
                      hidden ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-100">
                          {SOUND_LABELS[name]}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            hasCustom
                              ? 'bg-amber-400/15 text-amber-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {hasCustom ? 'Custom' : 'Default'}
                        </span>
                        {hidden ? (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Disembunyikan
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-[11px] text-slate-500">
                        {meta?.fileName || 'Sintesis bawaan aplikasi'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => audioEngine.play(name)}
                        disabled={busy}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Putar
                      </button>
                      <label
                        className={`cursor-pointer rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 transition-colors hover:border-emerald-400 hover:text-emerald-200 ${
                          busy ? 'pointer-events-none opacity-40' : ''
                        }`}
                      >
                        Ganti Audio
                        <input
                          type="file"
                          accept=".mp3,.wav,.ogg,.m4a,.aac,.webm,audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/webm"
                          disabled={busy}
                          ref={(el) => {
                            if (el) builtinFileInputRefs.current.set(name, el);
                          }}
                          onChange={(event) => {
                            const selected = event.target.files?.[0] ?? null;
                            const inputEl = event.target as HTMLInputElement;
                            void replaceBuiltinSound(name, selected, inputEl);
                          }}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void resetBuiltinSound(name)}
                        disabled={!hasCustom || busy}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleBuiltinHidden(name, !hidden)}
                        disabled={busy}
                        className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-[11px] font-semibold text-red-300 transition-colors hover:border-red-400 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {hidden ? 'Tampilkan' : 'Sembunyikan'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4"
          >
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              Unggah Suara Baru
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                File Audio
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg"
                  onChange={(event) => {
                    const selected = event.target.files?.[0] ?? null;
                    setFile(selected);
                    if (selected && !label.trim()) {
                      setLabel(selected.name.replace(/\.[^.]+$/, ''));
                    }
                    event.target.value = '';
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-normal normal-case tracking-normal text-slate-200 file:mr-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-200"
                />
              </label>

              <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Label Tombol
                <input
                  type="text"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Contoh: Tepuk Tangan"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-100 outline-none focus:border-amber-400"
                />
              </label>

              <div className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Warna Tombol
                <div className="flex flex-wrap gap-2">
                  {SOUND_COLOR_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setColor(option.value)}
                      title={option.label}
                      aria-label={option.label}
                      aria-pressed={color === option.value}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${option.swatch} ${
                        color === option.value
                          ? 'scale-110 border-slate-100'
                          : 'border-transparent hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Keyboard Shortcut
                <input
                  type="text"
                  value={shortcut}
                  maxLength={1}
                  onChange={(event) =>
                    setShortcut(event.target.value.toLowerCase())
                  }
                  placeholder="1–9 / A–Z"
                  className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center text-sm font-bold uppercase tracking-normal text-slate-100 outline-none focus:border-amber-400"
                />
              </label>
            </div>

            {error ? (
              <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl border border-emerald-500/50 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:border-emerald-400 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? 'Menyimpan…' : 'Simpan Suara'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                disabled={busy}
                className="rounded-xl border border-slate-700 bg-slate-950/60 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Bersihkan
              </button>
              {file ? (
                <span className="text-[11px] text-slate-500">
                  {file.name} · {formatSize(file.size)}
                </span>
              ) : null}
            </div>
          </form>

          <div className="flex flex-col gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              Suara Kustom ({sounds.length})
            </h3>

            {sounds.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
                Belum ada suara kustom. Unggah file audio di atas untuk membuat tombol
                soundboard baru.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {sounds.map((sound) => (
                  <li
                    key={sound.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 ${
                      sound.hidden ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`h-3 w-3 shrink-0 rounded-full ${soundColorSwatch(
                          sound.color,
                        )}`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-100">
                            {sound.label}
                          </span>
                          <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {sound.shortcut}
                          </span>
                          {sound.hidden ? (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              Disembunyikan
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-[11px] text-slate-500">
                          {sound.fileName}
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleHidden(sound)}
                        disabled={busy}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {sound.hidden ? 'Tampilkan' : 'Sembunyikan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeSound(sound)}
                        disabled={busy}
                        className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition-colors hover:border-red-400 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
