import { PlayableSettlementId } from './factionsSystem';
import { RemotePlayerState, RoomSummary } from './multiplayerTypes';

export interface MultiplayerCallbacks {
  onConnected?: (info: {
    playerId: string;
    settlementId: PlayableSettlementId;
    room: RoomSummary;
    sharedSaveJson: string | null;
    initialPlayers: RemotePlayerState[];
  }) => void;
  onRoomState?: (room: RoomSummary, notice?: string) => void;
  onPlayerState?: (state: RemotePlayerState) => void;
  onPlayerLeft?: (playerId: string, name?: string) => void;
  onBossHit?: (bossId: string, damage: number, byName: string) => void;
  onWallHit?: (wallId: string, damage: number, byName: string) => void;
  onChat?: (msg: { playerId: string; name: string; settlementId: string; text: string; ts: number }) => void;
  onSaveLoaded?: (sharedSaveJson: string, byName: string, room: RoomSummary) => void;
  onError?: (message: string) => void;
  onStatusChange?: (status: 'connecting' | 'connected' | 'reconnecting' | 'disconnected') => void;
}

export async function apiCreateRoom(
  hostName: string,
  sharedSaveJson?: string | null
): Promise<{ ok: true; room: RoomSummary } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostName,
        sharedSaveJson: sharedSaveJson || undefined,
      }),
    });
    const data = (await res.json()) as { room?: RoomSummary; error?: string };
    if (!res.ok || !data.room) {
      return { ok: false, error: data.error || 'Не удалось создать комнату.' };
    }
    return { ok: true, room: data.room };
  } catch {
    return { ok: false, error: 'Сервер кооператива недоступен.' };
  }
}

export async function apiFetchRooms(): Promise<RoomSummary[]> {
  try {
    const res = await fetch('/api/rooms');
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: RoomSummary[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export async function apiGetRoom(
  code: string
): Promise<{ ok: true; room: RoomSummary; sharedSaveJson: string | null } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}`);
    const data = (await res.json()) as {
      room?: RoomSummary;
      sharedSaveJson?: string | null;
      error?: string;
    };
    if (!res.ok || !data.room) {
      return { ok: false, error: data.error || 'Комната не найдена.' };
    }
    return { ok: true, room: data.room, sharedSaveJson: data.sharedSaveJson ?? null };
  } catch {
    return { ok: false, error: 'Не удалось связаться с сервером комнаты.' };
  }
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private closedManually = false;
  private reconnectTimer: number | null = null;
  private lastSendAt = 0;
  public playerId: string | null = null;
  public settlementId: PlayableSettlementId;
  public readonly roomCode: string;
  public readonly playerName: string;
  private callbacks: MultiplayerCallbacks;

  constructor(
    roomCode: string,
    playerName: string,
    settlementId: PlayableSettlementId,
    callbacks: MultiplayerCallbacks
  ) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.playerName = playerName;
    this.settlementId = settlementId;
    this.callbacks = callbacks;
  }

  public connect(): void {
    this.closedManually = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.closedManually) return;
    this.callbacks.onStatusChange?.('connecting');

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'join',
          roomCode: this.roomCode,
          playerName: this.playerName,
          settlementId: this.settlementId,
        })
      );
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
        const type = msg.type;
        if (type === 'room_joined') {
          this.playerId = String(msg.playerId);
          this.settlementId = msg.settlementId as PlayableSettlementId;
          this.callbacks.onStatusChange?.('connected');
          this.callbacks.onConnected?.({
            playerId: this.playerId,
            settlementId: this.settlementId,
            room: msg.room as RoomSummary,
            sharedSaveJson: (msg.sharedSaveJson as string | null) ?? null,
            initialPlayers: Array.isArray(msg.playersStates)
              ? (msg.playersStates as RemotePlayerState[])
              : [],
          });
        } else if (type === 'room_state') {
          this.callbacks.onRoomState?.(msg.room as RoomSummary, msg.notice as string | undefined);
        } else if (type === 'player_state') {
          this.callbacks.onPlayerState?.(msg.state as RemotePlayerState);
        } else if (type === 'player_left') {
          this.callbacks.onPlayerLeft?.(String(msg.playerId), msg.name as string | undefined);
        } else if (type === 'boss_hit') {
          this.callbacks.onBossHit?.(String(msg.bossId), Number(msg.damage) || 0, String(msg.byName || 'Союзник'));
        } else if (type === 'wall_hit') {
          this.callbacks.onWallHit?.(String(msg.wallId), Number(msg.damage) || 0, String(msg.byName || 'Союзник'));
        } else if (type === 'chat') {
          this.callbacks.onChat?.({
            playerId: String(msg.playerId),
            name: String(msg.name),
            settlementId: String(msg.settlementId),
            text: String(msg.text),
            ts: Number(msg.ts) || Date.now(),
          });
        } else if (type === 'save_loaded') {
          this.callbacks.onSaveLoaded?.(
            String(msg.sharedSaveJson || ''),
            String(msg.byName || 'Хост'),
            msg.room as RoomSummary
          );
        } else if (type === 'error') {
          this.callbacks.onError?.(String(msg.message || 'Ошибка комнаты'));
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      if (this.closedManually) {
        this.callbacks.onStatusChange?.('disconnected');
        return;
      }
      this.callbacks.onStatusChange?.('reconnecting');
      if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => {
        this.openSocket();
      }, 2200);
    };

    ws.onerror = () => {
      // onclose handles reconnect cleanly
    };
  }

  public sendPlayerState(state: Omit<RemotePlayerState, 'playerId' | 'name' | 'settlementId' | 'updatedAt'>): void {
    const now = performance.now();
    if (now - this.lastSendAt < 65) return; // ~15Hz smooth throttle
    this.lastSendAt = now;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'state', state }));
    }
  }

  public sendBossHit(bossId: string, damage: number): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'boss_hit', bossId, damage }));
    }
  }

  public sendWallHit(wallId: string, damage: number): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'wall_hit', wallId, damage }));
    }
  }

  public sendChat(text: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'chat', text }));
    }
  }

  public sendLoadSave(sharedSaveJson: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'load_save', sharedSaveJson }));
    }
  }

  public disconnect(): void {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
