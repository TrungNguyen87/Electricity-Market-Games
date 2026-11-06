import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface SeatRecord {
  seatId: string;
  role: string;
  label: string;
  region: string;
  isHuman: boolean;
  playerName: string;
  ready: boolean;
  kpiScore: number;
  netProfitEur: number;
}

interface TickerRecord {
  id: string;
  time: string;
  actor: string;
  role: string;
  actionText: string;
  nodeImpactText: string;
  severity: string;
}

interface RoomRecord {
  roomCode: string;
  difficulty: number;
  playerCountPreset: number;
  dayIndex: number;
  phase: string;
  seats: SeatRecord[];
  causeEffectTicker: TickerRecord[];
}

/**
 * Authoritative 14-Seat Hybrid Human-Bot Room Registry for GridLock NL.
 * Supports 2 to 10+ human players joining via 4-letter Room Code while unclaimed seats
 * remain operated by Adaptive CPU Bots.
 */
const DEFAULT_14_SEATS: SeatRecord[] = [
  { seatId: 'TSO_1', role: 'TSO', label: 'TenneT National 380kV', region: 'National Hub', isHuman: false, playerName: 'CPU TenneT Bot', ready: true, kpiScore: 86, netProfitEur: 52000 },
  { seatId: 'DSO_1', role: 'DSO', label: 'Liander DSO (North/East)', region: 'Gelderland & Coast', isHuman: false, playerName: 'CPU Liander Bot', ready: true, kpiScore: 79, netProfitEur: 41000 },
  { seatId: 'DSO_2', role: 'DSO', label: 'Stedin/Enexis DSO (West/Port)', region: 'Randstad & Port', isHuman: false, playerName: 'CPU Stedin Bot', ready: true, kpiScore: 82, netProfitEur: 44500 },
  { seatId: 'BRP_1', role: 'BRP', label: 'NorthSea Offshore Wind BRP', region: 'Node 1 North', isHuman: false, playerName: 'CPU WindTrader Bot', ready: true, kpiScore: 84, netProfitEur: 64500 },
  { seatId: 'BRP_2', role: 'BRP', label: 'Rijnmond CCGT Gas BRP', region: 'Node 4 Port', isHuman: false, playerName: 'CPU GasTrader Bot', ready: true, kpiScore: 77, netProfitEur: 49200 },
  { seatId: 'BRP_3', role: 'BRP', label: 'ZonKracht Solar Aggregator BRP', region: 'Node 2 East', isHuman: false, playerName: 'CPU SolarBRP Bot', ready: true, kpiScore: 75, netProfitEur: 38900 },
  { seatId: 'CSP_1', role: 'CSP', label: 'Sympower VPP Aggregator', region: 'East & North Fleet', isHuman: false, playerName: 'CPU Sympower Bot', ready: true, kpiScore: 83, netProfitEur: 31400 },
  { seatId: 'CSP_2', role: 'CSP', label: 'Dexter Flex VPP Fleet', region: 'West & Port Fleet', isHuman: false, playerName: 'CPU Dexter Bot', ready: true, kpiScore: 80, netProfitEur: 27800 },
  { seatId: 'SUPPLIER_1', role: 'SUPPLIER', label: 'VastZeker Retail BV', region: 'National Retail', isHuman: false, playerName: 'CPU VastZeker Bot', ready: true, kpiScore: 78, netProfitEur: 36500 },
  { seatId: 'SUPPLIER_2', role: 'SUPPLIER', label: 'FlexStroom Dynamic NL', region: 'National Retail', isHuman: false, playerName: 'CPU FlexStroom Bot', ready: true, kpiScore: 81, netProfitEur: 41200 },
  { seatId: 'END_USER_1', role: 'END_USER', label: 'Gelderland Cluster (2,500 Homes)', region: 'Node 2 East', isHuman: false, playerName: 'CPU Gelderland Swarm', ready: true, kpiScore: 76, netProfitEur: 4.8 },
  { seatId: 'END_USER_2', role: 'END_USER', label: 'Brabant Cluster (2,500 Homes)', region: 'Node 2 East', isHuman: false, playerName: 'CPU Brabant Swarm', ready: true, kpiScore: 74, netProfitEur: 3.9 },
  { seatId: 'END_USER_3', role: 'END_USER', label: 'Randstad Cluster (2,500 Homes)', region: 'Node 3 West', isHuman: false, playerName: 'CPU Randstad Swarm', ready: true, kpiScore: 77, netProfitEur: 5.1 },
  { seatId: 'END_USER_4', role: 'END_USER', label: 'Zeeland/Port Cluster (2,500 Homes)', region: 'Node 4 Port', isHuman: false, playerName: 'CPU Zeeland Swarm', ready: true, kpiScore: 79, netProfitEur: 6.2 },
];

const rooms = new Map<string, RoomRecord>();
const clientRooms = new WeakMap<WebSocket, string>();

function getOrCreateRoom(roomCode?: string): RoomRecord {
  const code = (roomCode || 'NL50').toUpperCase().slice(0, 6);
  const existing = rooms.get(code);
  if (existing) {
    return existing;
  }
  const created: RoomRecord = {
    roomCode: code,
    difficulty: 2, // 1 = Starter/Trainee, 2 = Practitioner, 3 = Market Master
    playerCountPreset: 6,
    dayIndex: 0,
    phase: 'PHASE_1_CONTRACTING',
    seats: DEFAULT_14_SEATS.map((s) => ({ ...s })),
    causeEffectTicker: [
      {
        id: 'init-ce-1',
        time: '06:00',
        actor: 'TenneT 380kV',
        role: 'TSO',
        actionText: 'Room initialized with 14 active Dutch electricity market seats (M_scale = 2,500x per End User cluster).',
        nodeImpactText: '50.00 Hz Nominal',
        severity: 'INFO',
      },
    ],
  };
  rooms.set(code, created);
  return created;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // REST endpoint for room status check
  app.get('/api/room/:code', (req, res) => {
    const room = getOrCreateRoom(req.params.code);
    res.json(room);
  });

  function broadcastToRoom(roomCode: string, payload: unknown) {
    const msg = JSON.stringify(payload);
    wss.clients.forEach((client) => {
      if (client.readyState === 1 && clientRooms.get(client) === roomCode) {
        client.send(msg);
      }
    });
  }

  wss.on('connection', (ws: WebSocket) => {
    clientRooms.set(ws, 'NL50');

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(raw.toString());
        const currentCode = clientRooms.get(ws) || 'NL50';
        const room = getOrCreateRoom(data.roomCode || currentCode);
        clientRooms.set(ws, room.roomCode);

        if (data.type === 'room:join') {
          ws.send(JSON.stringify({ type: 'room:state', room }));
        } else if (data.type === 'seat:claim') {
          const { seatId, playerName, isHuman } = data;
          room.seats = room.seats.map((s: SeatRecord) =>
            s.seatId === seatId
              ? {
                  ...s,
                  isHuman: Boolean(isHuman),
                  playerName: isHuman
                    ? playerName || `Player_${seatId}`
                    : DEFAULT_14_SEATS.find((d) => d.seatId === seatId)?.playerName || 'CPU Bot',
                  ready: !isHuman,
                }
              : s
          );
          broadcastToRoom(room.roomCode, { type: 'room:state', room });
        } else if (data.type === 'preset:apply') {
          const { presetCount, difficulty } = data;
          if (difficulty) room.difficulty = Number(difficulty);
          if (presetCount) room.playerCountPreset = Number(presetCount);

          // Apply recommended role distribution for 2..10 players
          const presetSeatIdsByCount: Record<number, string[]> = {
            1: ['END_USER_1'],
            2: ['END_USER_1', 'SUPPLIER_1'],
            3: ['END_USER_1', 'CSP_1', 'DSO_1'],
            4: ['END_USER_1', 'SUPPLIER_1', 'BRP_1', 'DSO_1'],
            5: ['END_USER_1', 'SUPPLIER_1', 'CSP_1', 'BRP_1', 'DSO_1'],
            6: ['TSO_1', 'DSO_1', 'BRP_1', 'CSP_1', 'SUPPLIER_1', 'END_USER_1'],
            8: ['TSO_1', 'DSO_1', 'BRP_1', 'BRP_2', 'CSP_1', 'SUPPLIER_1', 'SUPPLIER_2', 'END_USER_1'],
            10: ['TSO_1', 'DSO_1', 'DSO_2', 'BRP_1', 'BRP_2', 'CSP_1', 'CSP_2', 'SUPPLIER_1', 'END_USER_1', 'END_USER_2'],
          };
          const activeHumanSeats = presetSeatIdsByCount[Number(presetCount)] || presetSeatIdsByCount[6];
          room.seats = DEFAULT_14_SEATS.map((s: SeatRecord, idx: number) => {
            const human = activeHumanSeats.includes(s.seatId);
            return {
              ...s,
              isHuman: human,
              playerName: human ? `Human_${s.role}_${idx + 1}` : s.playerName,
              ready: !human,
            };
          });
          broadcastToRoom(room.roomCode, { type: 'room:state', room });
        } else if (data.type === 'seat:ready') {
          const { seatId, ready, kpiScore, netProfitEur } = data;
          room.seats = room.seats.map((s: SeatRecord) =>
            s.seatId === seatId
              ? {
                  ...s,
                  ready: Boolean(ready),
                  kpiScore: typeof kpiScore === 'number' ? kpiScore : s.kpiScore,
                  netProfitEur: typeof netProfitEur === 'number' ? netProfitEur : s.netProfitEur,
                }
              : s
          );
          broadcastToRoom(room.roomCode, { type: 'room:state', room });
        } else if (data.type === 'ticker:event') {
          const ev: TickerRecord = {
            id: `ce-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: data.time || new Date().toTimeString().slice(0, 5),
            actor: data.actor || 'Player',
            role: data.role || 'END_USER',
            actionText: data.actionText || '',
            nodeImpactText: data.nodeImpactText || '',
            severity: data.severity || 'INFO',
          };
          room.causeEffectTicker = [ev, ...room.causeEffectTicker.slice(0, 29)];
          broadcastToRoom(room.roomCode, { type: 'room:state', room });
        } else if (data.type === 'gm:assign_role') {
          const { seatId, role, playerName } = data;
          if (seatId) {
            room.seats = room.seats.map((s: SeatRecord) =>
              s.seatId === seatId
                ? {
                    ...s,
                    role: role || s.role,
                    isHuman: true,
                    playerName: playerName || s.playerName,
                  }
                : s
            );
          }
          const ev: TickerRecord = {
            id: `ce-${Date.now()}-gm`,
            time: new Date().toTimeString().slice(0, 5),
            actor: 'Game Master',
            role: role || 'TSO',
            actionText: `Game Master reassigned ${playerName || seatId || 'Player'} to role ${role}.`,
            nodeImpactText: `Role → ${role}`,
            severity: 'INFO',
          };
          room.causeEffectTicker = [ev, ...room.causeEffectTicker.slice(0, 29)];
          broadcastToRoom(room.roomCode, {
            type: 'gm:role_assigned',
            seatId,
            role,
            playerName,
            room,
          });
        }
      } catch {
        // Ignore malformed messages
      }
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GridLock NL Server + WebSocket running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
