import { useGameStore } from '../store/gameStore';
import type {
  Language,
  Possession,
  TeamColors,
  TeamNames,
  TeamState,
} from '../store/gameStore';

const CHANNEL_NAME = 'basketball-official-live';
export const WS_PATH = '/__scoreboard/ws';
export const INFO_PATH = '/__scoreboard/info';

const SEND_INTERVAL_MS = 80;
const RECONNECT_MIN_MS = 600;
const RECONNECT_MAX_MS = 5000;
const LIVE_TIMEOUT_MS = 4000;
const HEARTBEAT_MS = 2500;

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
};

type StateMessage = {
  kind: 'state';
  sender: string;
  sentAt: number;
  snapshot: LiveSnapshot;
};

type RequestMessage = {
  kind: 'request';
  sender: string;
};

type LiveMessage = StateMessage | RequestMessage;

export type LiveStatus = 'connecting' | 'waiting' | 'live';

const senderId = `client-${Math.random().toString(36).slice(2, 10)}`;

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

export function getWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${WS_PATH}`;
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
  if (kind !== 'state' && kind !== 'request') return null;
  return data as LiveMessage;
}

export function startLiveController(): () => void {
  const channel = createChannel();
  let socket: WebSocket | null = null;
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
      snapshot,
    };

    try {
      channel?.postMessage(message);
    } catch {
    }
    if (socket && socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(JSON.stringify(message));
      } catch {
      }
    }
  };

  const scheduleSend = () => {
    if (closed || sendTimer !== null) return;
    sendTimer = setTimeout(() => {
      sendTimer = null;
      if (!closed) sendState(false);
    }, SEND_INTERVAL_MS);
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer !== null) return;
    const delay = reconnectDelay;
    reconnectDelay = Math.min(
      RECONNECT_MAX_MS,
      Math.round(reconnectDelay * 1.6),
    );
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (closed) return;
    let next: WebSocket;
    try {
      next = new WebSocket(getWsUrl());
    } catch {
      scheduleReconnect();
      return;
    }
    socket = next;
    next.onopen = () => {
      if (closed) return;
      reconnectDelay = RECONNECT_MIN_MS;
      sendState(true);
    };
    next.onmessage = (event) => {
      const message = parseMessage(event.data);
      if (message?.kind === 'request' && message.sender !== senderId) {
        sendState(true);
      }
    };
    next.onerror = () => {
      try {
        next.close();
      } catch {
      }
    };
    next.onclose = () => {
      if (socket === next) socket = null;
      scheduleReconnect();
    };
  };

  if (channel) {
    channel.onmessage = (event) => {
      const message = parseMessage(event.data);
      if (message?.kind === 'request' && message.sender !== senderId) {
        sendState(true);
      }
    };
  }

  const unsubscribe = useGameStore.subscribe(scheduleSend);
  scheduleSend();
  connect();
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
    if (socket) {
      const current = socket;
      socket = null;
      current.onopen = null;
      current.onmessage = null;
      current.onerror = null;
      current.onclose = null;
      try {
        current.close();
      } catch {
      }
    }
  };
}

export function startLiveDisplay(
  onStatus: (status: LiveStatus) => void,
): () => void {
  const channel = createChannel();
  let socket: WebSocket | null = null;
  let closed = false;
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
    onStatus(
      socket && socket.readyState === WebSocket.OPEN ? 'waiting' : 'connecting',
    );
  };

  const requestState = () => {
    const message: RequestMessage = { kind: 'request', sender: senderId };
    try {
      channel?.postMessage(message);
    } catch {
    }
    if (socket && socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(JSON.stringify(message));
      } catch {
      }
    }
  };

  const handleRaw = (raw: unknown) => {
    const message = parseMessage(raw);
    if (message?.kind !== 'state' || message.sender === senderId) return;
    applySnapshot(message.snapshot);
    lastMessageAt = Date.now();
    reportStatus();
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer !== null) return;
    const delay = reconnectDelay;
    reconnectDelay = Math.min(
      RECONNECT_MAX_MS,
      Math.round(reconnectDelay * 1.6),
    );
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (closed) return;
    let next: WebSocket;
    try {
      next = new WebSocket(getWsUrl());
    } catch {
      scheduleReconnect();
      return;
    }
    socket = next;
    next.onopen = () => {
      if (closed) return;
      reconnectDelay = RECONNECT_MIN_MS;
      requestState();
      reportStatus();
    };
    next.onmessage = (event) => handleRaw(event.data);
    next.onerror = () => {
      try {
        next.close();
      } catch {
      }
    };
    next.onclose = () => {
      if (socket === next) socket = null;
      reportStatus();
      scheduleReconnect();
    };
  };

  if (channel) {
    channel.onmessage = (event) => handleRaw(event.data);
  }

  heartbeatTimer = setInterval(() => {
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
    if (socket) {
      const current = socket;
      socket = null;
      current.onopen = null;
      current.onmessage = null;
      current.onerror = null;
      current.onclose = null;
      try {
        current.close();
      } catch {
      }
    }
  };
}
