import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const VALID_SETTLEMENTS = new Set([
  'player',
  'neutral_trade',
  'aggressive_raider',
  'forest_hunters',
  'iron_bastion',
]);
const SETTLEMENT_ORDER = [
  'player',
  'neutral_trade',
  'aggressive_raider',
  'forest_hunters',
  'iron_bastion',
];
const MAX_ROOM_PLAYERS = 5;
const MAX_ACTIVE_ROOMS = 64;
const MAX_SHARED_SAVE_BYTES = 262_144;
const ROOM_IDLE_TTL_MS = 3 * 60 * 60 * 1000;
const RECONNECT_GRACE_MS = 10 * 60 * 1000;

interface ConnectedClient {
  ws: WebSocket;
  playerId: string;
  name: string;
  settlementId: string;
  lastState: Record<string, unknown> | null;
}

interface ReservedSlot {
  playerId: string;
  name: string;
  settlementId: string;
  lastState: Record<string, unknown> | null;
  disconnectedAt: number;
  reservedUntil: number;
}

interface SessionRoom {
  code: string;
  hostName: string;
  createdAt: number;
  lastActivityAt: number;
  sharedSaveJson: string | null;
  clients: Map<string, ConnectedClient>;
  reservedSlots: Map<string, ReservedSlot>;
}

const rooms = new Map<string, SessionRoom>();

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(5);
    for (let i = 0; i < 5; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!rooms.has(code)) return code;
  }
  return `R${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

function sanitizeCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Игрок';
  const cleaned = raw.replace(/[<>]/g, '').trim().slice(0, 26);
  return cleaned || 'Игрок';
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function pruneExpiredReservations(room: SessionRoom, now = Date.now()) {
  for (const [pid, slot] of room.reservedSlots.entries()) {
    if (slot.reservedUntil <= now) {
      room.reservedSlots.delete(pid);
    }
  }
}

function getRoomSummary(room: SessionRoom) {
  pruneExpiredReservations(room);
  const players = Array.from(room.clients.values()).map((c) => ({
    playerId: c.playerId,
    name: c.name,
    settlementId: c.settlementId,
  }));
  const reservedSettlements = Array.from(room.reservedSlots.values()).map((s) => s.settlementId);
  return {
    code: room.code,
    hostName: room.hostName,
    createdAt: room.createdAt,
    hasSharedSave: Boolean(room.sharedSaveJson),
    maxPlayers: MAX_ROOM_PLAYERS,
    players,
    takenSettlements: Array.from(new Set([...players.map((p) => p.settlementId), ...reservedSettlements])),
  };
}

function broadcastRoom(room: SessionRoom, payload: Record<string, unknown>, excludePlayerId?: string) {
  const text = JSON.stringify(payload);
  for (const client of room.clients.values()) {
    if (excludePlayerId && client.playerId === excludePlayerId) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(text);
    }
  }
}

function pruneStaleRooms() {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.clients.size === 0 && now - room.lastActivityAt > 15 * 60 * 1000) {
      rooms.delete(code);
    } else if (now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
      rooms.delete(code);
    }
  }
}

function getNewestMtimeMs(targetPath: string): number {
  let newest = 0;
  try {
    const stat = fs.statSync(targetPath);
    if (stat.isFile()) return stat.mtimeMs;
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) {
          continue;
        }
        const childNewest = getNewestMtimeMs(path.join(targetPath, entry.name));
        if (childNewest > newest) newest = childNewest;
      }
    }
  } catch {
    return 0;
  }
  return newest;
}

function hasFreshDistBuild(distDir: string): boolean {
  const distIndex = path.join(distDir, 'index.html');
  try {
    const distStat = fs.statSync(distIndex);
    const srcNewest = Math.max(
      getNewestMtimeMs(path.join(__dirname, 'src')),
      getNewestMtimeMs(path.join(__dirname, 'index.html')),
      getNewestMtimeMs(path.join(__dirname, 'vite.config.ts'))
    );
    return distStat.mtimeMs >= srcNewest;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || 'Content-Type, Authorization');
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: '300kb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    pruneStaleRooms();
    res.json({ ok: true, rooms: rooms.size });
  });

  // List active open session rooms for quick one-off play
  app.get('/api/rooms', (_req, res) => {
    pruneStaleRooms();
    const list = Array.from(rooms.values())
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
      .slice(0, 20)
      .map(getRoomSummary);
    res.json({ rooms: list });
  });

  // Create a new session room (fresh one-off OR with shared save JSON)
  app.post('/api/rooms', (req, res) => {
    pruneStaleRooms();
    if (rooms.size >= MAX_ACTIVE_ROOMS) {
      res.status(429).json({ error: 'Слишком много активных комнат, попробуйте позже.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const hostName = sanitizeName(body.hostName);
    let sharedSaveJson: string | null = null;

    if (typeof body.sharedSaveJson === 'string' && body.sharedSaveJson.trim().length > 0) {
      if (body.sharedSaveJson.length > MAX_SHARED_SAVE_BYTES) {
        res.status(400).json({ error: 'Файл сохранения превышает лимит 256 КБ.' });
        return;
      }
      try {
        const parsed = JSON.parse(body.sharedSaveJson);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          res.status(400).json({ error: 'Сохранение должно быть JSON-объектом.' });
          return;
        }
        sharedSaveJson = body.sharedSaveJson;
      } catch {
        res.status(400).json({ error: 'Некорректный JSON сохранения.' });
        return;
      }
    }

    const code = generateRoomCode();
    const now = Date.now();
    const room: SessionRoom = {
      code,
      hostName,
      createdAt: now,
      lastActivityAt: now,
      sharedSaveJson,
      clients: new Map(),
      reservedSlots: new Map(),
    };
    rooms.set(code, room);

    res.status(201).json({
      room: getRoomSummary(room),
      hasSharedSave: Boolean(sharedSaveJson),
    });
  });

  // Fetch specific room info & optional shared save JSON
  app.get('/api/rooms/:code', (req, res) => {
    pruneStaleRooms();
    const code = sanitizeCode(req.params.code);
    if (!code || code.length < 4) {
      res.status(400).json({ error: 'Некорректный код комнаты.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Комната не найдена или сессия уже завершена.' });
      return;
    }
    res.json({
      room: getRoomSummary(room),
      sharedSaveJson: room.sharedSaveJson,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 300 * 1024,
  });

  wss.on('connection', (ws) => {
    let activeRoom: SessionRoom | null = null;
    let activeClient: ConnectedClient | null = null;

    const sendSelf = (payload: Record<string, unknown>) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(raw.toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'join') {
        const code = sanitizeCode(msg.roomCode);
        const room = rooms.get(code);
        if (!room) {
          sendSelf({ type: 'error', message: 'Комната не найдена. Проверьте код или создайте новую.' });
          return;
        }
        pruneExpiredReservations(room);
        const name = sanitizeName(msg.playerName);
        const requestedPlayerId =
          typeof msg.playerId === 'string' && /^[a-zA-Z0-9_-]{4,40}$/.test(msg.playerId)
            ? msg.playerId
            : null;
        let restoredSlot: ReservedSlot | null = null;
        if (requestedPlayerId && room.reservedSlots.has(requestedPlayerId)) {
          restoredSlot = room.reservedSlots.get(requestedPlayerId) ?? null;
        } else {
          const lowerName = name.toLowerCase();
          for (const slot of room.reservedSlots.values()) {
            if (slot.name.toLowerCase() === lowerName) {
              restoredSlot = slot;
              break;
            }
          }
        }
        if (restoredSlot) {
          room.reservedSlots.delete(restoredSlot.playerId);
        }

        if (room.clients.size >= MAX_ROOM_PLAYERS) {
          sendSelf({ type: 'error', message: 'Комната заполнена (максимум 5 поселений).' });
          return;
        }

        const taken = new Set<string>([
          ...Array.from(room.clients.values()).map((c) => c.settlementId),
          ...Array.from(room.reservedSlots.values()).map((s) => s.settlementId),
        ]);
        let requestedSettlement = restoredSlot
          ? restoredSlot.settlementId
          : typeof msg.settlementId === 'string' && VALID_SETTLEMENTS.has(msg.settlementId)
            ? msg.settlementId
            : 'player';

        if (taken.has(requestedSettlement)) {
          const fallback = SETTLEMENT_ORDER.find((s) => !taken.has(s));
          if (!fallback) {
            sendSelf({ type: 'error', message: 'Все 5 поселений в этой комнате уже заняты.' });
            return;
          }
          requestedSettlement = fallback;
        }

        const playerId = restoredSlot?.playerId ?? requestedPlayerId ?? crypto.randomBytes(6).toString('hex');

        // Leave previous room if re-joining on same socket
        if (activeRoom && activeClient) {
          activeRoom.clients.delete(activeClient.playerId);
          broadcastRoom(activeRoom, { type: 'player_left', playerId: activeClient.playerId });
          broadcastRoom(activeRoom, { type: 'room_state', room: getRoomSummary(activeRoom) });
        }

        const client: ConnectedClient = {
          ws,
          playerId,
          name,
          settlementId: requestedSettlement,
          lastState: restoredSlot?.lastState ?? null,
        };
        room.clients.set(playerId, client);
        room.lastActivityAt = Date.now();
        activeRoom = room;
        activeClient = client;

        // Send full snapshot to joining player
        const existingStates = Array.from(room.clients.values())
          .filter((c) => c.playerId !== playerId && c.lastState)
          .map((c) => c.lastState);

        sendSelf({
          type: 'room_joined',
          playerId,
          settlementId: requestedSettlement,
          room: getRoomSummary(room),
          sharedSaveJson: room.sharedSaveJson,
          playersStates: existingStates,
          restoredState: restoredSlot?.lastState ?? null,
        });

        broadcastRoom(
          room,
          {
            type: 'room_state',
            room: getRoomSummary(room),
            notice: `${name} присоединился к комнате`,
          },
          playerId
        );
        return;
      }

      if (!activeRoom || !activeClient) return;
      activeRoom.lastActivityAt = Date.now();

      if (type === 'state') {
        const st = (msg.state && typeof msg.state === 'object' ? msg.state : null) as Record<string, unknown> | null;
        if (!st) return;

        const sanitizedState: Record<string, unknown> = {
          playerId: activeClient.playerId,
          name: activeClient.name,
          settlementId: activeClient.settlementId,
          x: clampNum(st.x, -320, 320, 36),
          y: clampNum(st.y, -25, 160, 2),
          z: clampNum(st.z, -320, 320, 4),
          yaw: clampNum(st.yaw, -100, 100, 0),
          hp: clampNum(st.hp, 0, 5000, 100),
          maxHp: clampNum(st.maxHp, 10, 5000, 120),
          eraIndex: Math.floor(clampNum(st.eraIndex, 0, 5, 0)),
          meleeWeaponId: typeof st.meleeWeaponId === 'string' ? st.meleeWeaponId.slice(0, 32) : 'melee_claws',
          rangedWeaponId: typeof st.rangedWeaponId === 'string' ? st.rangedWeaponId.slice(0, 32) : 'ranged_stone',
          posture:
            st.posture === 'upright' || st.posture === 'quadruped' || st.posture === 'aquatic'
              ? st.posture
              : 'aquatic',
          palette: st.palette && typeof st.palette === 'object' ? st.palette : undefined,
          parts: Array.isArray(st.parts) ? st.parts.slice(0, 10) : undefined,
          vehicleId: typeof st.vehicleId === 'string' ? st.vehicleId.slice(0, 32) : null,
          moveSpeed: clampNum(st.moveSpeed, 0, 40, 0),
          isSwimming: Boolean(st.isSwimming),
          isFlying: Boolean(st.isFlying),
          attackProgress: clampNum(st.attackProgress, 0, 1, 0),
          isAimingRanged: Boolean(st.isAimingRanged),
          updatedAt: Date.now(),
        };

        activeClient.lastState = sanitizedState;
        broadcastRoom(
          activeRoom,
          { type: 'player_state', state: sanitizedState },
          activeClient.playerId
        );
        return;
      }

      if (type === 'boss_hit') {
        const bossId = typeof msg.bossId === 'string' ? msg.bossId.slice(0, 32) : '';
        const damage = Math.round(clampNum(msg.damage, 1, 250, 10));
        if (!bossId) return;
        broadcastRoom(
          activeRoom,
          { type: 'boss_hit', bossId, damage, byName: activeClient.name },
          activeClient.playerId
        );
        return;
      }

      if (type === 'wall_hit') {
        const wallId = typeof msg.wallId === 'string' ? msg.wallId.slice(0, 48) : '';
        const damage = Math.round(clampNum(msg.damage, 1, 250, 10));
        if (!wallId) return;
        broadcastRoom(
          activeRoom,
          { type: 'wall_hit', wallId, damage, byName: activeClient.name },
          activeClient.playerId
        );
        return;
      }

      if (type === 'chat') {
        const text = typeof msg.text === 'string' ? msg.text.replace(/[<>]/g, '').trim().slice(0, 140) : '';
        if (!text) return;
        broadcastRoom(activeRoom, {
          type: 'chat',
          playerId: activeClient.playerId,
          name: activeClient.name,
          settlementId: activeClient.settlementId,
          text,
          ts: Date.now(),
        });
        return;
      }

      if (type === 'load_save') {
        if (typeof msg.sharedSaveJson !== 'string' || msg.sharedSaveJson.length > MAX_SHARED_SAVE_BYTES) {
          sendSelf({ type: 'error', message: 'Не удалось загрузить сохранение в комнату (слишком большой файл).' });
          return;
        }
        try {
          const parsed = JSON.parse(msg.sharedSaveJson);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
          activeRoom.sharedSaveJson = msg.sharedSaveJson;
          broadcastRoom(activeRoom, {
            type: 'save_loaded',
            byName: activeClient.name,
            sharedSaveJson: msg.sharedSaveJson,
            room: getRoomSummary(activeRoom),
          });
        } catch {
          sendSelf({ type: 'error', message: 'Некорректный JSON сохранения.' });
        }
      }
    });

    ws.on('close', () => {
      if (activeRoom && activeClient) {
        const now = Date.now();
        activeRoom.clients.delete(activeClient.playerId);
        activeRoom.reservedSlots.set(activeClient.playerId, {
          playerId: activeClient.playerId,
          name: activeClient.name,
          settlementId: activeClient.settlementId,
          lastState: activeClient.lastState,
          disconnectedAt: now,
          reservedUntil: now + RECONNECT_GRACE_MS,
        });
        activeRoom.lastActivityAt = now;
        broadcastRoom(activeRoom, {
          type: 'player_left',
          playerId: activeClient.playerId,
          name: activeClient.name,
        });
        broadcastRoom(activeRoom, {
          type: 'room_state',
          room: getRoomSummary(activeRoom),
        });
      }
    });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const useStaticDist = IS_PROD || hasFreshDistBuild(distDir);

  if (useStaticDist) {
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      // Never serve HTML for missing JS/CSS/asset requests (prevents silent module MIME errors)
      if (
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/') ||
        req.path.startsWith('/api/') ||
        /\.(?:js|mjs|css|map|json|png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(req.path)
      ) {
        res.status(404).type('text/plain').send('Asset not found');
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        cors: { origin: true, credentials: true },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[evo-server] Listening on http://0.0.0.0:${PORT} (mode=${useStaticDist ? (IS_PROD ? 'prod' : 'dev-dist') : 'dev-vite'})`
    );
  });
}

startServer().catch((err) => {
  console.error('[evo-server] Fatal startup error:', err);
  process.exit(1);
});
