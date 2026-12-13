export const SOUND_COLOR_OPTIONS = [
  {
    value: 'amber',
    label: 'Amber',
    swatch: 'bg-amber-400',
    button:
      'border-amber-500/50 bg-amber-500/10 text-amber-200 hover:border-amber-400 hover:text-amber-100',
  },
  {
    value: 'emerald',
    label: 'Emerald',
    swatch: 'bg-emerald-400',
    button:
      'border-emerald-500/50 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400 hover:text-emerald-100',
  },
  {
    value: 'sky',
    label: 'Sky',
    swatch: 'bg-sky-400',
    button:
      'border-sky-500/50 bg-sky-500/10 text-sky-200 hover:border-sky-400 hover:text-sky-100',
  },
  {
    value: 'violet',
    label: 'Violet',
    swatch: 'bg-violet-400',
    button:
      'border-violet-500/50 bg-violet-500/10 text-violet-200 hover:border-violet-400 hover:text-violet-100',
  },
  {
    value: 'rose',
    label: 'Rose',
    swatch: 'bg-rose-400',
    button:
      'border-rose-500/50 bg-rose-500/10 text-rose-200 hover:border-rose-400 hover:text-rose-100',
  },
  {
    value: 'cyan',
    label: 'Cyan',
    swatch: 'bg-cyan-400',
    button:
      'border-cyan-500/50 bg-cyan-500/10 text-cyan-200 hover:border-cyan-400 hover:text-cyan-100',
  },
  {
    value: 'orange',
    label: 'Orange',
    swatch: 'bg-orange-400',
    button:
      'border-orange-500/50 bg-orange-500/10 text-orange-200 hover:border-orange-400 hover:text-orange-100',
  },
  {
    value: 'lime',
    label: 'Lime',
    swatch: 'bg-lime-400',
    button:
      'border-lime-500/50 bg-lime-500/10 text-lime-200 hover:border-lime-400 hover:text-lime-100',
  },
] as const;

export type SoundColor = (typeof SOUND_COLOR_OPTIONS)[number]['value'];

export const DEFAULT_SOUND_COLOR: SoundColor = 'amber';

export function soundColorButton(color: SoundColor): string {
  const option =
    SOUND_COLOR_OPTIONS.find((item) => item.value === color) ??
    SOUND_COLOR_OPTIONS[0];
  return option.button;
}

export function soundColorSwatch(color: SoundColor): string {
  const option =
    SOUND_COLOR_OPTIONS.find((item) => item.value === color) ??
    SOUND_COLOR_OPTIONS[0];
  return option.swatch;
}

export type CustomSound = {
  id: string;
  label: string;
  fileName: string;
  mimeType: string;
  color: SoundColor;
  shortcut: string;
  hidden: boolean;
  createdAt: number;
};

export type StoredCustomSound = CustomSound & {
  blob: Blob;
};

export type BuiltinSoundName =
  | 'gameHorn'
  | 'shotClockBuzzer'
  | 'organCharge'
  | 'defenseBeat'
  | 'refereeWhistle'
  | 'crowdCheer'
  | 'score';

export type BuiltinSound = {
  name: BuiltinSoundName;
  fileName: string;
  mimeType: string;
  hidden: boolean;
  hasCustom: boolean;
  updatedAt: number;
};

export type StoredBuiltinSound = {
  name: BuiltinSoundName;
  fileName: string;
  mimeType: string;
  hidden: boolean;
  updatedAt: number;
  blob: Blob | null;
};

const DB_NAME = 'basketball-official-soundboard';
const DB_VERSION = 3;
const STORE_NAME = 'sounds';
const BUILTIN_STORE_NAME = 'builtinSounds';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB tidak didukung di browser ini.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BUILTIN_STORE_NAME)) {
        db.createObjectStore(BUILTIN_STORE_NAME, { keyPath: 'name' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      // Self-healing: if any required store is missing, delete DB and retry
      const hasSounds = db.objectStoreNames.contains(STORE_NAME);
      const hasBuiltin = db.objectStoreNames.contains(BUILTIN_STORE_NAME);
      if (!hasSounds || !hasBuiltin) {
        db.close();
        const deleteReq = window.indexedDB.deleteDatabase(DB_NAME);
        deleteReq.onsuccess = () => {
          // Retry opening after deletion
          const retryReq = window.indexedDB.open(DB_NAME, DB_VERSION);
          retryReq.onupgradeneeded = () => {
            const retryDb = retryReq.result;
            if (!retryDb.objectStoreNames.contains(STORE_NAME)) {
              retryDb.createObjectStore(STORE_NAME, { keyPath: 'id' });
            }
            if (!retryDb.objectStoreNames.contains(BUILTIN_STORE_NAME)) {
              retryDb.createObjectStore(BUILTIN_STORE_NAME, { keyPath: 'name' });
            }
          };
          retryReq.onsuccess = () => resolve(retryReq.result);
          retryReq.onerror = () =>
            reject(retryReq.error ?? new Error('Gagal membuka IndexedDB setelah reset.'));
        };
        deleteReq.onerror = () =>
          reject(deleteReq.error ?? new Error('Gagal menghapus IndexedDB lama.'));
        return;
      }
      resolve(db);
    };
    request.onerror = () =>
      reject(request.error ?? new Error('Gagal membuka IndexedDB.'));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Transaksi IndexedDB gagal.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('Transaksi IndexedDB gagal.'));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('Transaksi IndexedDB dibatalkan.'));
  });
}

export function toCustomSound(sound: StoredCustomSound): CustomSound {
  const { blob: _blob, ...meta } = sound;
  return meta;
}

export function toBuiltinSound(sound: StoredBuiltinSound): BuiltinSound {
  return {
    name: sound.name,
    fileName: sound.fileName,
    mimeType: sound.mimeType,
    hidden: sound.hidden,
    hasCustom: sound.blob !== null,
    updatedAt: sound.updatedAt,
  };
}

export async function listCustomSounds(): Promise<StoredCustomSound[]> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE_NAME);
    const result = await requestToPromise(store.getAll());
    await done;
    return (result as StoredCustomSound[]).sort(
      (a, b) => a.createdAt - b.createdAt,
    );
  } finally {
    db.close();
  }
}

export async function getCustomSound(
  id: string,
): Promise<StoredCustomSound | undefined> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE_NAME);
    const result = await requestToPromise(store.get(id));
    await done;
    return result as StoredCustomSound | undefined;
  } finally {
    db.close();
  }
}

export async function saveCustomSound(
  sound: StoredCustomSound,
): Promise<StoredCustomSound> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE_NAME);
    await requestToPromise(store.put(sound));
    await done;
    return sound;
  } finally {
    db.close();
  }
}

export async function updateCustomSound(
  id: string,
  patch: Partial<Pick<CustomSound, 'label' | 'color' | 'shortcut' | 'hidden'>>,
): Promise<StoredCustomSound | undefined> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE_NAME);
    const existing = (await requestToPromise(
      store.get(id),
    )) as StoredCustomSound | undefined;
    if (!existing) {
      await done;
      return undefined;
    }

    const next: StoredCustomSound = { ...existing, ...patch };
    await requestToPromise(store.put(next));
    await done;
    return next;
  } finally {
    db.close();
  }
}

export async function deleteCustomSound(id: string): Promise<void> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE_NAME);
    await requestToPromise(store.delete(id));
    await done;
  } finally {
    db.close();
  }
}

export async function listBuiltinSounds(): Promise<StoredBuiltinSound[]> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(BUILTIN_STORE_NAME, 'readonly');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(BUILTIN_STORE_NAME);
    const result = await requestToPromise(store.getAll());
    await done;
    return result as StoredBuiltinSound[];
  } finally {
    db.close();
  }
}

export async function getBuiltinSound(
  name: BuiltinSoundName,
): Promise<StoredBuiltinSound | undefined> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(BUILTIN_STORE_NAME, 'readonly');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(BUILTIN_STORE_NAME);
    const result = await requestToPromise(store.get(name));
    await done;
    return result as StoredBuiltinSound | undefined;
  } finally {
    db.close();
  }
}

export async function saveBuiltinSound(
  sound: StoredBuiltinSound,
): Promise<StoredBuiltinSound> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(BUILTIN_STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(BUILTIN_STORE_NAME);
    await requestToPromise(store.put(sound));
    await done;
    return sound;
  } finally {
    db.close();
  }
}

export async function setBuiltinSoundHidden(
  name: BuiltinSoundName,
  hidden: boolean,
): Promise<StoredBuiltinSound> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(BUILTIN_STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(BUILTIN_STORE_NAME);
    const existing = (await requestToPromise(
      store.get(name),
    )) as StoredBuiltinSound | undefined;

    const next: StoredBuiltinSound = existing
      ? { ...existing, hidden, updatedAt: Date.now() }
      : {
          name,
          fileName: '',
          mimeType: '',
          hidden,
          updatedAt: Date.now(),
          blob: null,
        };

    await requestToPromise(store.put(next));
    await done;
    return next;
  } finally {
    db.close();
  }
}

export async function clearBuiltinSoundOverride(
  name: BuiltinSoundName,
): Promise<void> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(BUILTIN_STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(BUILTIN_STORE_NAME);
    const existing = (await requestToPromise(
      store.get(name),
    )) as StoredBuiltinSound | undefined;

    if (!existing) {
      await done;
      return;
    }

    if (existing.hidden) {
      await requestToPromise(
        store.put({
          ...existing,
          fileName: '',
          mimeType: '',
          blob: null,
          updatedAt: Date.now(),
        }),
      );
    } else {
      await requestToPromise(store.delete(name));
    }
    await done;
  } finally {
    db.close();
  }
}

export const ACCEPTED_AUDIO_EXTENSIONS = /\.(mp3|wav|ogg|m4a|aac|webm)$/i;
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

export function isAcceptedAudioFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  const byMime =
    type === 'audio/mpeg' ||
    type === 'audio/mp3' ||
    type === 'audio/wav' ||
    type === 'audio/x-wav' ||
    type === 'audio/wave' ||
    type === 'audio/ogg' ||
    type === 'audio/vorbis' ||
    type === 'audio/mp4' ||
    type === 'audio/m4a' ||
    type === 'audio/aac' ||
    type === 'audio/webm' ||
    type === 'application/octet-stream';
  return (byMime || ACCEPTED_AUDIO_EXTENSIONS.test(file.name)) &&
    file.size <= MAX_AUDIO_BYTES;
}
