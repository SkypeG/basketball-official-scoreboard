import Peer from 'peerjs';
import type { DataConnection, PeerOptions } from 'peerjs';
import { useGameStore } from '../store/gameStore';
import type {
  Language,
  Possession,
  TeamColors,
  TeamNames,
  TeamSide,
  TeamState,
} from '../store/gameStore';
import { audioEngine } from './audioEngine';
import type { SoundName } from './audioEngine';

const CHANNEL_NAME = 'basketball-official-live';
const PEER_PREFIX = 'bos-scoreboard-';
const ROOM_STORAGE_KEY = 'bos-live-room';
const ROOM_PARAM = 'room';
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_LENGTH = 6;

const SEND_INTERVAL_MS = 80;
const RECONNECT_MIN_MS = 800;
const RECONNECT_MAX_MS = 6000;
const LIVE_TIMEOUT_MS = 4000;
const HEARTBEAT_MS = 2500;

export const LIVE_ROOM_EVENT = 'bos-live-room-changed';

export type LiveStatus = 'connecting' | 'waiting' | 'live';

export type RemoteSoundInfo = {
  id: string;
  label: string;
  color: string;
};

export type LiveSnapshot = {
  gameClock: number;
  shotClock: number;
  isGameClockRunning: boolean;
  isShotClockRunning: boolean;
  possession: Possession;
  period: number;
  foulBonusLimit: number;
  regulationQuarters: number;
  home: TeamState;
  away: TeamState;
  teamNames: TeamNames;
  teamColors: TeamColors;
  language: Language;
  customSounds: RemoteSoundInfo[];
};

export type RemoteCommand =
  | { type: 'PLAY_SOUND'; sound: SoundName }
  | { type: 'PLAY_CUSTOM_SOUND'; id: string }
  | { type: 'STOP_ALL_AUDIO' }
  | { type: 'ADD_SCORE'; team: TeamSide; points: number; sound?: boolean }
  | { type: 'ADD_FOUL'; team: TeamSide }
  | { type: 'USE_TIMEOUT'; team: TeamSide }
  | { type: 'TOGGLE_GAME_CLOCK' }
  | { type: 'TOGGLE_SHOT_CLOCK' }
  | { type: 'RESET_SHOT_CLOCK'; seconds: number }
  | { type: 'SET_POSSESSION'; team: TeamSide };

type StateMessage = {
  kind: 'state';
  sender: string;
  sentAt: number;
  room: string | null;
  snapshot: LiveSnapshot;
};

type RequestMessage = {
  kind: 'request';
  sender: string;
  room: string | null;
};

type CommandMessage = {
  kind: 'command';
  sender: string;
  sentAt: number;
  room: string | null;
  action: RemoteCommand;
};

type LiveMessage = StateMessage | RequestMessage | CommandMessage;

const senderId = `client-${Math.random().toString(36).slice(2, 10)}`;

const PEER_OPTIONS: PeerOptions = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
    ],
  },
};

function generateRoom(): string {
  let room = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(ROOM_LENGTH);
    crypto.getRandomValues(bytes);
    for (let index = 0; index < bytes.length; index += 1) {
      room += ROOM_ALPHABET[bytes[index] % ROOM_ALPHABET.length];
    }
    return room;
  }
  for (let index = 0; index < ROOM_LENGTH; index += 1) {
    room += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return room;
}

let cachedRoom: string | null = null;

function persistRoom(room: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(ROOM_STORAGE_KEY, room);
  } catch {
    /* storage unavailable */
  }
}

function announceRoom(room: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(LIVE_ROOM_EVENT, { detail: room }));
  } catch {
    /* ignore */
  }
}

export function getLiveRoomId(): string {
  if (cachedRoom) return cachedRoom;
  if (typeof window !== 'undefined') {
    try {
      const stored = window.sessionStorage.getItem(ROOM_STORAGE_KEY);
      if (stored && /^[A-Z0-9]{4,12}$/.test(stored)) {
        cachedRoom = stored;
        return stored;
      }
    } catch {
      /* ignore */
    }
  }
  cachedRoom = generateRoom();
  persistRoom(cachedRoom);
  return cachedRoom;
}

function createNewRoom(): string {
  cachedRoom = generateRoom();
  persistRoom(cachedRoom);
  announceRoom(cachedRoom);
  return cachedRoom;
}

export function readRoomFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const room = new URLSearchParams(window.location.search).get(ROOM_PARAM);
    return room && /^[A-Z0-9]{4,12}$/i.test(room) ? room.toUpperCase() : null;
  } catch {
    return null;
  }
}

export function buildDisplayUrl(room: string = getLiveRoomId()): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('mode', 'display');
  url.searchParams.set(ROOM_PARAM, room);
  return url.toString();
}

export function buildRemoteUrl(room: string = getLiveRoomId()): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('mode', 'remote');
  url.searchParams.set(ROOM_PARAM, room);
  return url.toString();
}

let remoteCustomSounds: RemoteSoundInfo[] = [];

export function setRemoteCustomSounds(sounds: RemoteSoundInfo[]): void {
  remoteCustomSounds = sounds;
}

function getPeerId(room: string): string {
  return `${PEER_PREFIX}${room}`;
}

function readSnapshot(): LiveSnapshot {
  const state = useGameStore.getState();
  return {
    gameClock: state.gameClock,
    shotClock: state.shotClock,
    isGameClockRunning: state.isGameClockRunning,
    isShotClockRunning: state.isShotClockRunning,
    possession: state.possession,
    period: state.period,
    foulBonusLimit: state.foulBonusLimit,
    regulationQuarters: state.regulationQuarters,
    home: state.home,
    away: state.away,
    teamNames: state.teamNames,
    teamColors: state.teamColors,
    language: state.language,
    customSounds: remoteCustomSounds,
  };
}

function applySnapshot(snapshot: LiveSnapshot) {
  useGameStore.setState({
    gameClock: snapshot.gameClock,
    shotClock: snapshot.shotClock,
    isGameClockRunning: snapshot.isGameClockRunning,
    isShotClockRunning: snapshot.isShotClockRunning,
    possession: snapshot.possession,
    period: snapshot.period,
    foulBonusLimit: snapshot.foulBonusLimit,
    regulationQuarters: snapshot.regulationQuarters,
    home: snapshot.home,
    away: snapshot.away,
    teamNames: snapshot.teamNames,
    teamColors: snapshot.teamColors,
    language: snapshot.language,
  });
}

function executeRemoteCommand(action: RemoteCommand): void {
  const state = useGameStore.getState();

  switch (action.type) {
    case 'PLAY_SOUND':
      audioEngine.play(action.sound);
      break;
    case 'PLAY_CUSTOM_SOUND':
      audioEngine.playCustomSound(action.id);
      break;
    case 'STOP_ALL_AUDIO':
      audioEngine.stopAll();
      break;
    case 'ADD_SCORE':
      if (action.points < 0) {
        state.correctScore(action.team, -action.points);
      } else if (action.points > 0) {
        state.addScore(action.team, action.points);
        if (action.sound) audioEngine.play('score');
      }
      break;
    case 'ADD_FOUL':
      state.addTeamFoul(action.team);
      break;
    case 'USE_TIMEOUT':
      state.useTimeout(action.team);
      break;
    case 'TOGGLE_GAME_CLOCK':
      state.toggleGameClock();
      break;
    case 'TOGGLE_SHOT_CLOCK':
      state.toggleShotClock();
      break;
    case 'RESET_SHOT_CLOCK':
      state.resetShotClock(Math.max(0, action.seconds));
      break;
    case 'SET_POSSESSION':
      state.setPossession(action.team);
      break;
    default:
      break;
  }
}

function createChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(CHANNEL_NAME);
  } catch {
    return null;
  }
}

function parseMessage(raw: unknown): LiveMessage | null {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object') return null;
  const kind = (data as { kind?: unknown }).kind;
  if (kind !== 'state' && kind !== 'request' && kind !== 'command') return null;
  return data as LiveMessage;
}

function nextDelay(current: number): number {
  return Math.min(RECONNECT_MAX_MS, Math.round(current * 1.6));
}

export function startLiveController(): () => void {
  const channel = createChannel();
  const connections = new Set<DataConnection>();
  let room = getLiveRoomId();
  let peer: Peer | null = null;
  let closed = false;
  let reconnectDelay = RECONNECT_MIN_MS;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let sendTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let lastSnapshotJson = '';

  const sendState = (force: boolean) => {
    const snapshot = readSnapshot();
    const snapshotJson = JSON.stringify(snapshot);
    if (!force && snapshotJson === lastSnapshotJson) return;
    lastSnapshotJson = snapshotJson;

    const message: StateMessage = {
      kind: 'state',
      sender: senderId,
      sentAt: Date.now(),
      room,
      snapshot,
    };

    try {
      channel?.postMessage(message);
    } catch {
      /* ignore */
    }
    connections.forEach((connection) => {
      if (!connection.open) return;
      try {
        connection.send(message);
      } catch {
        /* connection dropped; ignored until close event */
      }
    });
  };

  const scheduleSend = () => {
    if (closed || sendTimer !== null) return;
    sendTimer = setTimeout(() => {
      sendTimer = null;
      if (!closed) sendState(false);
    }, SEND_INTERVAL_MS);
  };

  const destroyPeer = () => {
    const current = peer;
    peer = null;
    connections.clear();
    if (!current) return;
    try {
      current.destroy();
    } catch {
      /* ignore */
    }
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer !== null) return;
    const delay = reconnectDelay;
    reconnectDelay = nextDelay(reconnectDelay);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!closed) connect();
    }, delay);
  };

  const connect = () => {
    if (closed) return;
    destroyPeer();
    let next: Peer;
    try {
      next = new Peer(getPeerId(room), PEER_OPTIONS);
    } catch {
      scheduleReconnect();
      return;
    }
    peer = next;

    next.on('open', () => {
      if (closed) return;
      reconnectDelay = RECONNECT_MIN_MS;
      sendState(true);
    });

    next.on('connection', (connection) => {
      const drop = () => {
        connections.delete(connection);
      };
      connection.on('open', () => {
        if (closed) return;
        connections.add(connection);
        sendState(true);
      });
      connection.on('data', (raw) => {
        const message = parseMessage(raw);
        if (!message) return;
        if (message.kind === 'request') {
          sendState(true);
        } else if (message.kind === 'command') {
          executeRemoteCommand(message.action);
          sendState(true);
        }
      });
      connection.on('close', drop);
      connection.on('error', drop);
    });

    next.on('disconnected', () => {
      if (closed) return;
      try {
        next.reconnect();
      } catch {
        scheduleReconnect();
      }
    });

    next.on('error', (error) => {
      if (closed) return;
      if (error.type === 'unavailable-id') {
        room = createNewRoom();
        lastSnapshotJson = '';
        destroyPeer();
        reconnectDelay = RECONNECT_MIN_MS;
        scheduleReconnect();
        return;
      }
      if (peer === next) destroyPeer();
      scheduleReconnect();
    });

    next.on('close', () => {
      if (peer === next) peer = null;
      connections.clear();
      scheduleReconnect();
    });
  };

  if (channel) {
    channel.onmessage = (event) => {
      const message = parseMessage(event.data);
      if (!message) return;
      if (message.room && message.room !== room) return;
      if (message.kind === 'request' && message.sender !== senderId) {
        sendState(true);
      } else if (message.kind === 'command' && message.sender !== senderId) {
        executeRemoteCommand(message.action);
        sendState(true);
      }
    };
  }

  const unsubscribe = useGameStore.subscribe(scheduleSend);
  connect();
  scheduleSend();
  heartbeatTimer = setInterval(() => {
    if (!closed) sendState(true);
  }, HEARTBEAT_MS);

  return () => {
    closed = true;
    unsubscribe();
    if (sendTimer !== null) {
      clearTimeout(sendTimer);
      sendTimer = null;
    }
    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (channel) {
      channel.onmessage = null;
      channel.close();
    }
    destroyPeer();
  };
}

export function startLiveDisplay(
  onStatus: (status: LiveStatus) => void,
): () => void {
  const channel = createChannel();
  const room = readRoomFromUrl();
  let peer: Peer | null = null;
  let connection: DataConnection | null = null;
  let closed = false;
  let peerReady = false;
  let reconnectDelay = RECONNECT_MIN_MS;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let lastMessageAt = 0;

  const reportStatus = () => {
    if (closed) return;
    const live =
      lastMessageAt > 0 && Date.now() - lastMessageAt < LIVE_TIMEOUT_MS;
    if (live) {
      onStatus('live');
      return;
    }
    onStatus(peerReady || connection?.open ? 'waiting' : 'connecting');
  };

  const requestState = () => {
    const message: RequestMessage = {
      kind: 'request',
      sender: senderId,
      room,
    };
    try {
      channel?.postMessage(message);
    } catch {
      /* ignore */
    }
    if (connection?.open) {
      try {
        connection.send(message);
      } catch {
        /* ignore */
      }
    }
  };

  const handleRaw = (raw: unknown) => {
    const message = parseMessage(raw);
    if (message?.kind !== 'state' || message.sender === senderId) return;
    if (room && message.room && message.room !== room) return;
    applySnapshot(message.snapshot);
    lastMessageAt = Date.now();
    reportStatus();
  };

  const destroyConnection = () => {
    const current = connection;
    connection = null;
    if (!current) return;
    try {
      current.close();
    } catch {
      /* ignore */
    }
  };

  const destroyPeer = () => {
    const current = peer;
    peer = null;
    peerReady = false;
    destroyConnection();
    if (!current) return;
    try {
      current.destroy();
    } catch {
      /* ignore */
    }
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer !== null) return;
    const delay = reconnectDelay;
    reconnectDelay = nextDelay(reconnectDelay);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (closed) return;
      if (!room) return;
      if (!peer || !peer.open) {
        connect();
      } else {
        connectToOperator();
      }
    }, delay);
  };

  const connectToOperator = () => {
    if (closed || !room || !peer || !peer.open) return;
    if (connection?.open) return;
    destroyConnection();
    let next: DataConnection;
    try {
      next = peer.connect(getPeerId(room), { reliable: true });
    } catch {
      scheduleReconnect();
      return;
    }
    connection = next;

    next.on('open', () => {
      if (closed) return;
      reconnectDelay = RECONNECT_MIN_MS;
      requestState();
      reportStatus();
    });
    next.on('data', handleRaw);
    next.on('close', () => {
      if (connection === next) connection = null;
      reportStatus();
      scheduleReconnect();
    });
    next.on('error', () => {
      if (connection === next) connection = null;
      reportStatus();
      scheduleReconnect();
    });
  };

  const connect = () => {
    if (closed || !room) {
      reportStatus();
      return;
    }
    destroyPeer();
    let next: Peer;
    try {
      next = new Peer(PEER_OPTIONS);
    } catch {
      scheduleReconnect();
      return;
    }
    peer = next;

    next.on('open', () => {
      if (closed) return;
      peerReady = true;
      reconnectDelay = RECONNECT_MIN_MS;
      reportStatus();
      connectToOperator();
    });

    next.on('disconnected', () => {
      if (closed) return;
      try {
        next.reconnect();
      } catch {
        scheduleReconnect();
      }
    });

    next.on('error', () => {
      if (closed) return;
      if (peer === next) destroyPeer();
      reportStatus();
      scheduleReconnect();
    });

    next.on('close', () => {
      if (peer === next) {
        peer = null;
        peerReady = false;
      }
      reportStatus();
      scheduleReconnect();
    });
  };

  if (channel) {
    channel.onmessage = (event) => handleRaw(event.data);
  }

  heartbeatTimer = setInterval(() => {
    if (closed) return;
    reportStatus();
    if (lastMessageAt === 0 || Date.now() - lastMessageAt > LIVE_TIMEOUT_MS) {
      requestState();
    }
  }, HEARTBEAT_MS);

  onStatus('connecting');
  requestState();
  connect();

  return () => {
    closed = true;
    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (channel) {
      channel.onmessage = null;
      channel.close();
    }
    destroyPeer();
  };
}

export type RemoteClient = {
  stop: () => void;
  send: (action: RemoteCommand) => void;
};

export function startLiveRemote(
  onStatus: (status: LiveStatus) => void,
  onSnapshot: (snapshot: LiveSnapshot) => void,
): RemoteClient {
  const channel = createChannel();
  const room = readRoomFromUrl();
  let peer: Peer | null = null;
  let connection: DataConnection | null = null;
  let closed = false;
  let peerReady = false;
  let reconnectDelay = RECONNECT_MIN_MS;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let lastMessageAt = 0;

  const reportStatus = () => {
    if (closed) return;
    const live =
      lastMessageAt > 0 && Date.now() - lastMessageAt < LIVE_TIMEOUT_MS;
    if (live) {
      onStatus('live');
      return;
    }
    onStatus(peerReady || connection?.open ? 'waiting' : 'connecting');
  };

  const sendMessage = (message: CommandMessage) => {
    try {
      channel?.postMessage(message);
    } catch {
      /* ignore */
    }
    if (connection?.open) {
      try {
        connection.send(message);
      } catch {
        /* ignore */
      }
    }
  };

  const send = (action: RemoteCommand) => {
    sendMessage({
      kind: 'command',
      sender: senderId,
      sentAt: Date.now(),
      room,
      action,
    });
  };

  const requestState = () => {
    const message: RequestMessage = {
      kind: 'request',
      sender: senderId,
      room,
    };
    try {
      channel?.postMessage(message);
    } catch {
      /* ignore */
    }
    if (connection?.open) {
      try {
        connection.send(message);
      } catch {
        /* ignore */
      }
    }
  };

  const handleRaw = (raw: unknown) => {
    const message = parseMessage(raw);
    if (message?.kind !== 'state' || message.sender === senderId) return;
    if (room && message.room && message.room !== room) return;
    onSnapshot(message.snapshot);
    lastMessageAt = Date.now();
    reportStatus();
  };

  const destroyConnection = () => {
    const current = connection;
    connection = null;
    if (!current) return;
    try {
      current.close();
    } catch {
      /* ignore */
    }
  };

  const destroyPeer = () => {
    const current = peer;
    peer = null;
    peerReady = false;
    destroyConnection();
    if (!current) return;
    try {
      current.destroy();
    } catch {
      /* ignore */
    }
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer !== null) return;
    const delay = reconnectDelay;
    reconnectDelay = nextDelay(reconnectDelay);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (closed) return;
      if (!room) return;
      if (!peer || !peer.open) {
        connect();
      } else {
        connectToOperator();
      }
    }, delay);
  };

  const connectToOperator = () => {
    if (closed || !room || !peer || !peer.open) return;
    if (connection?.open) return;
    destroyConnection();
    let next: DataConnection;
    try {
      next = peer.connect(getPeerId(room), { reliable: true });
    } catch {
      scheduleReconnect();
      return;
    }
    connection = next;

    next.on('open', () => {
      if (closed) return;
      reconnectDelay = RECONNECT_MIN_MS;
      requestState();
      reportStatus();
    });
    next.on('data', handleRaw);
    next.on('close', () => {
      if (connection === next) connection = null;
      reportStatus();
      scheduleReconnect();
    });
    next.on('error', () => {
      if (connection === next) connection = null;
      reportStatus();
      scheduleReconnect();
    });
  };

  const connect = () => {
    if (closed || !room) {
      reportStatus();
      return;
    }
    destroyPeer();
    let next: Peer;
    try {
      next = new Peer(PEER_OPTIONS);
    } catch {
      scheduleReconnect();
      return;
    }
    peer = next;

    next.on('open', () => {
      if (closed) return;
      peerReady = true;
      reconnectDelay = RECONNECT_MIN_MS;
      reportStatus();
      connectToOperator();
    });

    next.on('disconnected', () => {
      if (closed) return;
      try {
        next.reconnect();
      } catch {
        scheduleReconnect();
      }
    });

    next.on('error', () => {
      if (closed) return;
      if (peer === next) destroyPeer();
      reportStatus();
      scheduleReconnect();
    });

    next.on('close', () => {
      if (peer === next) {
        peer = null;
        peerReady = false;
      }
      reportStatus();
      scheduleReconnect();
    });
  };

  if (channel) {
    channel.onmessage = (event) => handleRaw(event.data);
  }

  heartbeatTimer = setInterval(() => {
    if (closed) return;
    reportStatus();
    if (lastMessageAt === 0 || Date.now() - lastMessageAt > LIVE_TIMEOUT_MS) {
      requestState();
    }
  }, HEARTBEAT_MS);

  onStatus('connecting');
  requestState();
  connect();

  return {
    send,
    stop: () => {
      closed = true;
      if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (channel) {
        channel.onmessage = null;
        channel.close();
      }
      destroyPeer();
    },
  };
}
