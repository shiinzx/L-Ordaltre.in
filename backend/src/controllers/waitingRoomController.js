const { v4: uuidv4 } = require('uuid');

/**
 * Virtual Waiting Room / Waiting List Engine (In-Memory Traffic Guard)
 * Protects ticketing portal & event pages during high-traffic ticket drops.
 *
 * - Tracks active visitors (slots) & FIFO waiting queue per scope (e.g. tenant/event).
 * - Automatic stale-session pruning so closed tabs never hold slots indefinitely.
 * - Configurable live by Super Admin (enabled, maxConcurrent, sessionTtlSeconds).
 */

const config = {
  enabled: true,
  maxConcurrent: Math.max(1, parseInt(process.env.WAITING_ROOM_MAX_ACTIVE || '50', 10)),
  activeHeartbeatTtlMs: 45 * 1000,   // Active visitor must ping within 45s (client pings every 15s)
  queueHeartbeatTtlMs: 35 * 1000,    // Queued visitor must poll within 35s (client polls every 3s)
  avgSecondsPerSlot: 25,             // Used for friendly wait time estimate
};

// Map<scopeKey, { active: Map<visitorId, { lastSeen, admittedAt }>, queue: Array<{ visitorId, joinedAt, lastSeen }> }>
const rooms = new Map();

function normalizeScope(raw) {
  const s = String(raw || 'global').trim().toLowerCase().replace(/[^a-z0-9:_-]/g, '').slice(0, 80);
  return s || 'global';
}

function getRoom(scopeKey) {
  if (!rooms.has(scopeKey)) {
    rooms.set(scopeKey, {
      active: new Map(),
      queue: [],
    });
  }
  return rooms.get(scopeKey);
}

// Prune expired active visitors & disconnected queued visitors, then promote FIFO
function pruneAndPromote(room) {
  const now = Date.now();

  for (const [vid, info] of room.active.entries()) {
    if (now - info.lastSeen > config.activeHeartbeatTtlMs) {
      room.active.delete(vid);
    }
  }

  room.queue = room.queue.filter((entry) => now - entry.lastSeen <= config.queueHeartbeatTtlMs);

  // Promote from front of FIFO queue while slots are available
  while (room.queue.length > 0 && room.active.size < config.maxConcurrent) {
    const next = room.queue.shift();
    if (!room.active.has(next.visitorId)) {
      room.active.set(next.visitorId, { lastSeen: now, admittedAt: now });
    }
  }
}

function buildStatusPayload(scopeKey, room, visitorId) {
  const now = Date.now();
  const isActive = room.active.has(visitorId);

  if (!config.enabled || isActive) {
    return {
      status: 'ADMITTED',
      visitorId,
      scope: scopeKey,
      enabled: config.enabled,
      activeCount: room.active.size,
      maxConcurrent: config.maxConcurrent,
      queueLength: room.queue.length,
      position: 0,
      estimatedWaitSeconds: 0,
      serverTime: now,
    };
  }

  const idx = room.queue.findIndex((e) => e.visitorId === visitorId);
  const position = idx >= 0 ? idx + 1 : room.queue.length + 1;
  const batchesAhead = Math.max(1, Math.ceil(position / Math.max(1, config.maxConcurrent)));
  const estimatedWaitSeconds = Math.max(5, Math.min(3600, position * Math.max(8, Math.round(config.avgSecondsPerSlot / Math.max(1, Math.min(5, config.maxConcurrent)))) * (batchesAhead > 1 ? 1 : 1)));

  return {
    status: 'WAITING',
    visitorId,
    scope: scopeKey,
    enabled: config.enabled,
    activeCount: room.active.size,
    maxConcurrent: config.maxConcurrent,
    queueLength: room.queue.length,
    position,
    estimatedWaitSeconds,
    serverTime: now,
  };
}

// POST /api/public/waiting-room/join
const joinWaitingRoom = (req, res) => {
  const scopeKey = normalizeScope(req.body?.scope || req.query?.scope);
  const visitorId = (req.body?.visitorId && String(req.body.visitorId).trim().slice(0, 64)) || uuidv4();
  const room = getRoom(scopeKey);
  const now = Date.now();

  pruneAndPromote(room);

  if (!config.enabled) {
    return res.json({ success: true, data: buildStatusPayload(scopeKey, room, visitorId) });
  }

  // Already active -> refresh heartbeat
  if (room.active.has(visitorId)) {
    const info = room.active.get(visitorId);
    info.lastSeen = now;
    return res.json({ success: true, data: buildStatusPayload(scopeKey, room, visitorId) });
  }

  // Already in queue -> refresh heartbeat & try promote
  const existingQ = room.queue.find((e) => e.visitorId === visitorId);
  if (existingQ) {
    existingQ.lastSeen = now;
    pruneAndPromote(room);
    return res.json({ success: true, data: buildStatusPayload(scopeKey, room, visitorId) });
  }

  // Slot available & nobody waiting ahead -> admit immediately
  if (room.active.size < config.maxConcurrent && room.queue.length === 0) {
    room.active.set(visitorId, { lastSeen: now, admittedAt: now });
  } else {
    room.queue.push({ visitorId, joinedAt: now, lastSeen: now });
    pruneAndPromote(room);
  }

  res.json({ success: true, data: buildStatusPayload(scopeKey, room, visitorId) });
};

// GET /api/public/waiting-room/status
const getWaitingRoomStatus = (req, res) => {
  const scopeKey = normalizeScope(req.query?.scope);
  const visitorId = String(req.query?.visitorId || '').trim().slice(0, 64);
  const room = getRoom(scopeKey);
  const now = Date.now();

  if (visitorId) {
    if (room.active.has(visitorId)) {
      room.active.get(visitorId).lastSeen = now;
    } else {
      const qEntry = room.queue.find((e) => e.visitorId === visitorId);
      if (qEntry) {
        qEntry.lastSeen = now;
      } else if (config.enabled) {
        // Visitor not yet registered -> enqueue or admit
        if (room.active.size < config.maxConcurrent && room.queue.length === 0) {
          room.active.set(visitorId, { lastSeen: now, admittedAt: now });
        } else {
          room.queue.push({ visitorId, joinedAt: now, lastSeen: now });
        }
      }
    }
  }

  pruneAndPromote(room);
  res.json({
    success: true,
    data: buildStatusPayload(scopeKey, room, visitorId || uuidv4()),
  });
};

// POST /api/public/waiting-room/leave
const leaveWaitingRoom = (req, res) => {
  const scopeKey = normalizeScope(req.body?.scope || req.query?.scope);
  const visitorId = String(req.body?.visitorId || req.query?.visitorId || '').trim();
  if (visitorId && rooms.has(scopeKey)) {
    const room = rooms.get(scopeKey);
    room.active.delete(visitorId);
    room.queue = room.queue.filter((e) => e.visitorId !== visitorId);
    pruneAndPromote(room);
  }
  res.json({ success: true });
};

// GET /api/admin/waiting-room/config (Super Admin live traffic overview + config)
const getWaitingRoomConfig = (req, res) => {
  let totalActive = 0;
  let totalWaiting = 0;
  const roomSummaries = [];

  for (const [scopeKey, room] of rooms.entries()) {
    pruneAndPromote(room);
    if (room.active.size > 0 || room.queue.length > 0) {
      totalActive += room.active.size;
      totalWaiting += room.queue.length;
      roomSummaries.push({
        scope: scopeKey,
        activeCount: room.active.size,
        queueLength: room.queue.length,
      });
    }
  }

  res.json({
    success: true,
    data: {
      enabled: config.enabled,
      maxConcurrent: config.maxConcurrent,
      totalActive,
      totalWaiting,
      rooms: roomSummaries,
    },
  });
};

// PUT /api/admin/waiting-room/config (Super Admin live update)
const updateWaitingRoomConfig = (req, res) => {
  const { enabled, maxConcurrent } = req.body || {};
  if (typeof enabled === 'boolean') {
    config.enabled = enabled;
  }
  if (maxConcurrent !== undefined) {
    const parsed = parseInt(maxConcurrent, 10);
    if (Number.isNaN(parsed) || parsed < 1 || parsed > 100000) {
      return res.status(400).json({ success: false, message: 'Batas pengunjung aktif harus antara 1 hingga 100.000' });
    }
    config.maxConcurrent = parsed;
  }

  // Re-evaluate all rooms immediately (e.g., if limit raised or disabled)
  for (const room of rooms.values()) {
    pruneAndPromote(room);
  }

  return getWaitingRoomConfig(req, res);
};

module.exports = {
  joinWaitingRoom,
  getWaitingRoomStatus,
  leaveWaitingRoom,
  getWaitingRoomConfig,
  updateWaitingRoomConfig,
};
