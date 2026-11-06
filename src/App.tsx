/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Volume2,
  VolumeX,
  BookOpen,
  Play,
  Pause,
  FastForward,
  RotateCcw,
  Award,
  Activity,
  Cpu,
  Sun,
  Wind,
  AlertCircle,
  CheckCircle2,
  ArrowUpRight,
  Layers,
  MapPin,
  BarChart3,
  Globe,
  Users,
  Radio,
  Bell,
  Wrench,
  BatteryWarning,
  X,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import {
  BrpPortfolioState,
  CauseEffectTickerItem,
  CspFleetNodePool,
  DifficultyLevel,
  EpexBid,
  GamePhase,
  GameScreenState,
  GridNodeId,
  GopacsRequest,
  HemsBlockSchedule,
  HistoricalDayPerformance,
  IntradayOrder,
  MarketFeedItem,
  MultiplayerSeat,
  PlayerRole,
  RegionalNodeState,
  RetailContractType,
  RoundSettlementSummary,
  SupplierState,
  TsoReserveState,
} from './types/game';
import {
  calculateEpexClearingPrices,
  computeRoundSettlement,
  computeTenneTImbalanceTick,
  createBaselineHistoricalPerformance,
  createInitialBrpState,
  createInitialCspFleet,
  createInitialHemsSchedule,
  createInitialSupplierState,
  createInitialTsoState,
  createRegionalNodes,
  DIFFICULTY_CONFIGS,
  generateGopacsRequests,
  generateIntradayOrderBook,
  householdKwToClusterMw,
  INITIAL_14_SEATS,
  M_SCALE_HOUSEHOLDS,
  MULTIPLAYER_PRESETS,
  ROLE_DEFINITIONS,
  simulateHemsDay,
  TIME_BLOCKS,
  WEATHER_SCENARIOS,
} from './engine/marketEngine';
import { GridMapCanvas } from './components/GridMapCanvas';
import { RoleWorkspaces } from './components/RoleWorkspaces';
import { CentralMarketMonitor } from './components/CentralMarketMonitor';
import { GddSummaryModal } from './components/GddSummaryModal';
import { HistoricalPerformanceChart } from './components/HistoricalPerformanceChart';
import { VisualStepByStepBoard, LearningLevel } from './components/VisualStepByStepBoard';
import { sound } from './utils/sound';

const PHASE_ORDER: GamePhase[] = [
  'PHASE_1_CONTRACTING',
  'PHASE_2_DAY_AHEAD',
  'PHASE_3_INTRADAY_GOPACS',
  'PHASE_4_REALTIME',
  'PHASE_5_SETTLEMENT',
];

const PHASE_METADATA: Record<
  GamePhase,
  { short: string; title: string; durationSec: number; hint: string }
> = {
  PHASE_1_CONTRACTING: {
    short: 'PHASE 1: CONTRACTING',
    title: 'Phase 1: Contracting & Grid Prep',
    durationSec: 90,
    hint: 'Review the weather forecast, pick your Retail/OTC contracts, or procure TSO/DSO reserves.',
  },
  PHASE_2_DAY_AHEAD: {
    short: 'PHASE 2: DAY-AHEAD (D-1)',
    title: 'Phase 2: EPEX Day-Ahead Auction & HEMS Schedule',
    durationSec: 120,
    hint: 'EPEX Spot auction clears via Merit Order. Schedule your time blocks and inspect DSO Red Alerts.',
  },
  PHASE_3_INTRADAY_GOPACS: {
    short: 'PHASE 3: INTRADAY & GOPACS',
    title: 'Phase 3: Intraday Order Book & GOPACS Congestion Management',
    durationSec: 120,
    hint: 'Weather forecast narrows! Trade Intraday or dispatch balanced GOPACS pairs (-MW Congested / +MW Uncongested).',
  },
  PHASE_4_REALTIME: {
    short: 'PHASE 4: REAL-TIME 50Hz',
    title: 'Phase 4: Real-Time Delivery & TenneT Imbalance Settlement',
    durationSec: 32,
    hint: 'Live delivery across all time blocks! Watch TenneT Regeltoestand (-1, +1, or 2) and transformer loads.',
  },
  PHASE_5_SETTLEMENT: {
    short: 'PHASE 5: SETTLEMENT',
    title: 'Phase 5: Financial Settlement & Asset Upgrades',
    durationSec: 60,
    hint: 'Review your daily financial receipt, normalized 0–100 Role KPI score, and invest in upgrades.',
  },
};

export default function App() {
  // Game Shell State
  const [screenState, setScreenState] = useState<GameScreenState>('TITLE_MENU');
  const [uiMode, setUiMode] = useState<'VISUAL_STEP_BY_STEP' | 'PRO_CONTROL_ROOM'>(
    'VISUAL_STEP_BY_STEP'
  );
  const [learningLevel, setLearningLevel] = useState<LearningLevel>(1);
  const [showProLobbyConfig, setShowProLobbyConfig] = useState<boolean>(false);
  const [selectedRole, setSelectedRole] = useState<PlayerRole>('END_USER');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(1);
  const [roomCode, setRoomCode] = useState<string>('NL50');
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [activePresetId, setActivePresetId] = useState<string>('FULL_6P');
  const [seats, setSeats] = useState<MultiplayerSeat[]>(() => INITIAL_14_SEATS);
  const [causeEffectTicker, setCauseEffectTicker] = useState<CauseEffectTickerItem[]>([
    {
      id: 'init-ce-1',
      time: '13:15',
      actor: 'KNMI Weather',
      role: 'SYSTEM',
      actionText: 'Solar peak reaches 95% output across Gelderland & Noord-Brabant!',
      nodeImpactText: 'Node 2 East: 118% 🔴',
      severity: 'WARNING',
    },
    {
      id: 'init-ce-2',
      time: '13:20',
      actor: 'EndUser_Lisa',
      role: 'END_USER',
      actionText: 'Cluster leader ready (M_scale = 2,500 smart homes). 11 kW EV = 27.5 MW on DSO Node East.',
      nodeImpactText: 'M_scale = 2,500x',
      severity: 'INFO',
    },
  ]);

  const [dayIndex, setDayIndex] = useState<number>(0); // 0..3 -> Days 1..4
  const [phase, setPhase] = useState<GamePhase>('PHASE_1_CONTRACTING');
  const [phaseTimeLeft, setPhaseTimeLeft] = useState<number>(90);
  const [activeBlockIndex, setActiveBlockIndex] = useState<number>(4); // Default 12-15 Solar Peak
  const [isGameMaster, setIsGameMaster] = useState<boolean>(false);
  const [isFastForward2x, setIsFastForward2x] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isGddModalOpen, setIsGddModalOpen] = useState<boolean>(false);
  const [shakeTrigger, setShakeTrigger] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const scenario = WEATHER_SCENARIOS[dayIndex] || WEATHER_SCENARIOS[0];

  // Player Cash & Upgrades
  const [playerCashEur, setPlayerCashEur] = useState<number>(250);
  const [batteryCapacityKwh, setBatteryCapacityKwh] = useState<number>(15);
  const [batteryDegradationPct, setBatteryDegradationPct] = useState<number>(0.2); // 0.1% per full cycle
  const [cumulativeBatteryCycles, setCumulativeBatteryCycles] = useState<number>(2);
  const [fuseLimitKw, setFuseLimitKw] = useState<number>(17.25);
  const [smartLoadBalancer, setSmartLoadBalancer] = useState<boolean>(false);
  const [hasUnreadKpiAlert, setHasUnreadKpiAlert] = useState<boolean>(true);
  const [roundSummaryToast, setRoundSummaryToast] = useState<{
    title: string;
    message: string;
    deltaKpi: number;
  } | null>(null);
  const [nodeUpgrades, setNodeUpgrades] = useState<Record<GridNodeId, number>>({
    NODE_NORTH: 0,
    NODE_EAST: 0,
    NODE_WEST: 0,
    NODE_PORT: 0,
  });

  // Role-specific states
  const [contractType, setContractType] = useState<RetailContractType>('DYNAMIC');
  const [hemsSchedule, setHemsSchedule] = useState<HemsBlockSchedule[]>(() =>
    createInitialHemsSchedule()
  );
  const [dsoFlexAlertActive, setDsoFlexAlertActive] = useState<boolean>(false);
  const [acceptedDsoFlexBonus, setAcceptedDsoFlexBonus] = useState<boolean>(false);

  const [supplierState, setSupplierState] = useState<SupplierState>(() =>
    createInitialSupplierState()
  );
  const [cspFleet, setCspFleet] = useState<CspFleetNodePool[]>(() =>
    createInitialCspFleet()
  );
  const [cspGopacsProfitEur, setCspGopacsProfitEur] = useState<number>(0);
  const [cspSolvedCount, setCspSolvedCount] = useState<number>(0);

  const [brpState, setBrpState] = useState<BrpPortfolioState>(() =>
    createInitialBrpState(WEATHER_SCENARIOS[0])
  );
  const [brpPassiveProfitEur, setBrpPassiveProfitEur] = useState<number>(0);
  const [playerEpexBids, setPlayerEpexBids] = useState<EpexBid[]>([]);
  const [intradayOrders, setIntradayOrders] = useState<IntradayOrder[]>([]);

  const [baseNodes, setBaseNodes] = useState<RegionalNodeState[]>(() => {
    const prices = calculateEpexClearingPrices(WEATHER_SCENARIOS[0]);
    return createRegionalNodes(WEATHER_SCENARIOS[0], prices);
  });
  const [selectedNodeId, setSelectedNodeId] = useState<GridNodeId>('NODE_EAST');
  const [gopacsRequests, setGopacsRequests] = useState<GopacsRequest[]>([]);

  const [tsoState, setTsoState] = useState<TsoReserveState>(() =>
    createInitialTsoState()
  );
  const [tickCounter, setTickCounter] = useState<number>(0);
  const [marketFeed, setMarketFeed] = useState<MarketFeedItem[]>([]);
  const [roundSettlement, setRoundSettlement] = useState<RoundSettlementSummary | null>(null);
  const [settledRoundsHistory, setSettledRoundsHistory] = useState<
    HistoricalDayPerformance[]
  >([]);

  // Connect to Real WebSocket Server (/ws) for Multiplayer Room Sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      try {
        socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        socket.onopen = () => {
          setWsConnected(true);
          socket?.send(JSON.stringify({ type: 'room:join', roomCode }));
        };

        socket.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.type === 'room:state' && payload.room) {
              if (Array.isArray(payload.room.seats)) {
                setSeats(payload.room.seats);
              }
              if (Array.isArray(payload.room.causeEffectTicker)) {
                setCauseEffectTicker(payload.room.causeEffectTicker);
              }
            } else if (payload.type === 'gm:role_assigned') {
              if (payload.room?.seats) {
                setSeats(payload.room.seats);
              }
              if (payload.room?.causeEffectTicker) {
                setCauseEffectTicker(payload.room.causeEffectTicker);
              }
              if (payload.role) {
                setSelectedRole(payload.role as PlayerRole);
              }
            }
          } catch {}
        };

        socket.onclose = () => {
          setWsConnected(false);
          reconnectTimer = setTimeout(connect, 3000);
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();
    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [roomCode]);

  const emitCauseEffect = useCallback(
    (
      actor: string,
      role: PlayerRole | 'SYSTEM',
      actionText: string,
      nodeImpactText: string,
      severity: CauseEffectTickerItem['severity'] = 'INFO'
    ) => {
      const time = TIME_BLOCKS[activeBlockIndex]?.label.slice(0, 5) || '13:20';
      const item: CauseEffectTickerItem = {
        id: `ce-${Date.now()}-${Math.random()}`,
        time,
        actor,
        role,
        actionText,
        nodeImpactText,
        severity,
      };
      setCauseEffectTicker((prev) => [item, ...prev.slice(0, 24)]);

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'ticker:event',
            roomCode,
            time,
            actor,
            role,
            actionText,
            nodeImpactText,
            severity,
          })
        );
      }
    },
    [activeBlockIndex, roomCode]
  );

  // Derived EPEX Clearing Prices across 8 blocks
  const epexPrices = useMemo(
    () =>
      calculateEpexClearingPrices(
        scenario,
        playerEpexBids,
        phase === 'PHASE_4_REALTIME' || phase === 'PHASE_5_SETTLEMENT',
        difficulty
      ),
    [scenario, playerEpexBids, phase, difficulty]
  );

  // Derived End User HEMS simulation across 8 blocks
  const hemsResults = useMemo(() => {
    const eastNode = baseNodes.find((n) => n.id === 'NODE_EAST');
    return simulateHemsDay(
      hemsSchedule,
      scenario,
      epexPrices,
      contractType,
      batteryCapacityKwh,
      fuseLimitKw,
      smartLoadBalancer,
      eastNode?.transformerTrippedBlocks,
      difficulty
    );
  }, [
    hemsSchedule,
    scenario,
    epexPrices,
    contractType,
    batteryCapacityKwh,
    fuseLimitKw,
    smartLoadBalancer,
    baseNodes,
    difficulty,
  ]);

  // Apply Micro-to-Macro Scaling Multiplier (M_scale = 2,500 homes) from End User HEMS schedule directly onto Node 2: East/South!
  const nodes = useMemo(() => {
    return baseNodes.map((n) => {
      if (n.id !== 'NODE_EAST') return n;
      const adjustedActuals = n.actualFlowMw.map((baseFlow, i) => {
        const res = hemsResults[i];
        if (!res) return baseFlow;
        // Baseline passive household in block i vs player's actual netGridKw scaled by 2,500 homes
        const passiveNetKw = TIME_BLOCKS[i].baseHouseLoadKw - 8.0 * scenario.solarProfile[i];
        const deltaHouseholdKw = res.netGridKw - passiveNetKw;
        const deltaClusterMw = householdKwToClusterMw(deltaHouseholdKw);
        // Remember: positive nodal flow = net export; positive household netGridKw = net import (reduces export or increases import)
        return Math.round(baseFlow - deltaClusterMw);
      });
      return {
        ...n,
        actualFlowMw: adjustedActuals,
      };
    });
  }, [baseNodes, hemsResults, scenario]);

  const pushFeed = useCallback(
    (
      actor: string,
      role: PlayerRole | 'SYSTEM',
      message: string,
      severity: MarketFeedItem['severity'] = 'INFO',
      curPhase: GamePhase = phase
    ) => {
      const now = new Date();
      const timestamp = now.toTimeString().slice(0, 8);
      setMarketFeed((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          timestamp,
          phase: curPhase,
          actor,
          role,
          message,
          severity,
        },
        ...prev.slice(0, 24),
      ]);
    },
    [phase]
  );

  // Apply a 1-to-10 Player Recommended Role Distribution Preset
  const handleApplyPreset = useCallback(
    (presetId: string) => {
      sound.playClick();
      setActivePresetId(presetId);
      const preset =
        MULTIPLAYER_PRESETS.find((p) => p.id === presetId) || MULTIPLAYER_PRESETS[0];

      setSeats((prev) =>
        prev.map((s, idx) => {
          const isHuman = preset.humanSeatIds.includes(s.seatId);
          return {
            ...s,
            isHuman,
            playerName: isHuman
              ? `${s.role === selectedRole ? 'You' : 'Player'}_${s.seatId}`
              : INITIAL_14_SEATS[idx]?.playerName || 'CPU Bot',
            ready: !isHuman,
          };
        })
      );

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'preset:apply',
            roomCode,
            presetCount: preset.playerCountNumeric,
            difficulty,
          })
        );
      }
    },
    [roomCode, difficulty, selectedRole]
  );

  const handleClaimSeat = useCallback(
    (seatId: string, role: PlayerRole) => {
      // Once game starts, only the Game Master can change player roles!
      if (screenState !== 'TITLE_MENU' && !isGameMaster) {
        sound.playAlertWarning();
        return;
      }
      sound.playClick();
      setSelectedRole(role);
      setSeats((prev) =>
        prev.map((s) =>
          s.seatId === seatId
            ? {
                ...s,
                isHuman: true,
                playerName: `You (${seatId})`,
                ready: false,
              }
            : s
        )
      );
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: isGameMaster ? 'gm:assign_role' : 'seat:claim',
            roomCode,
            seatId,
            role,
            playerName: `Player_${seatId}`,
            isHuman: true,
          })
        );
      }
    },
    [roomCode, screenState, isGameMaster]
  );

  // Game Master Exclusive Role Reassignment Handler (Only Game Master can change player roles after game start)
  const handleGameMasterChangePlayerRole = useCallback(
    (newRole: PlayerRole, targetSeatId?: string) => {
      if (screenState !== 'TITLE_MENU' && !isGameMaster) {
        sound.playAlertWarning();
        return;
      }
      sound.playClick(660);
      setSelectedRole(newRole);
      const seatToUpdate =
        targetSeatId ||
        seats.find((s) => s.role === newRole)?.seatId ||
        seats[0]?.seatId;

      setSeats((prev) =>
        prev.map((s) =>
          s.seatId === seatToUpdate
            ? {
                ...s,
                role: newRole,
                isHuman: true,
                playerName: `Assigned_${newRole}`,
              }
            : s
        )
      );

      pushFeed(
        'Game Master Desk',
        'SYSTEM',
        `Game Master reassigned active player desk to ${newRole}. Personal desk linked to ${newRole}.`,
        'INFO'
      );

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'gm:assign_role',
            roomCode,
            seatId: seatToUpdate,
            role: newRole,
            playerName: `Assigned_${newRole}`,
          })
        );
      }
    },
    [screenState, isGameMaster, seats, pushFeed, roomCode]
  );

  // Initialize a Simulated Day
  const initDayRound = useCallback(
    (targetDayIdx: number, roleToPlay: PlayerRole, preserveCash = false) => {
      const scen = WEATHER_SCENARIOS[targetDayIdx] || WEATHER_SCENARIOS[0];
      const basePrices = calculateEpexClearingPrices(scen, [], false, difficulty);
      const freshNodes = createRegionalNodes(scen, basePrices, nodeUpgrades);
      const freshGopacs = generateGopacsRequests(freshNodes);
      const freshIntraday = generateIntradayOrderBook(scen, basePrices);

      setDayIndex(targetDayIdx);
      setPhase('PHASE_1_CONTRACTING');
      setPhaseTimeLeft(PHASE_METADATA.PHASE_1_CONTRACTING.durationSec);
      setActiveBlockIndex(4);
      setPlayerEpexBids([]);
      setBaseNodes(freshNodes);
      setGopacsRequests(freshGopacs);
      setIntradayOrders(freshIntraday);
      setDsoFlexAlertActive(false);
      setAcceptedDsoFlexBonus(false);
      setCspGopacsProfitEur(0);
      setCspSolvedCount(0);
      setBrpPassiveProfitEur(0);
      setBrpState(createInitialBrpState(scen));
      setCspFleet(createInitialCspFleet());
      setTsoState(createInitialTsoState());
      setRoundSettlement(null);

      if (!preserveCash) {
        const def = ROLE_DEFINITIONS.find((r) => r.id === roleToPlay);
        setPlayerCashEur(def ? def.startingCashEur : 1000);
      }

      setMarketFeed([
        {
          id: `init-1-${Date.now()}`,
          timestamp: '06:00:00',
          phase: 'PHASE_1_CONTRACTING',
          actor: 'KNMI Weather Desk',
          role: 'SYSTEM',
          message: `${scen.title} (${DIFFICULTY_CONFIGS[difficulty].name}): Wind ${scen.forecastWindPct}% (±${DIFFICULTY_CONFIGS[difficulty].weatherUncertaintyPct}%), Sun ${scen.forecastSunPct}%, Temp ${scen.ambientOutdoorTempC}°C.`,
          severity: 'INFO',
        },
        {
          id: `init-2-${Date.now()}`,
          timestamp: '06:00:05',
          phase: 'PHASE_1_CONTRACTING',
          actor: 'TenneT TSO',
          role: 'TSO',
          message: '14-Seat Dutch Market Floor active. Target national frequency: 50.000 Hz (K_f = 1,000 MW/Hz).',
          severity: 'INFO',
        },
      ]);
    },
    [nodeUpgrades, difficulty]
  );

  // Start Game from Title Screen (Either into Role-Specific Personal Desk or Standalone Full-Page Central Screen)
  const handleStartGame = useCallback(
    (roleOverride?: PlayerRole, launchFullCentralScreen = false) => {
      const targetRole = roleOverride || selectedRole;
      setSelectedRole(targetRole);
      setIsFastForward2x(false);
      sound.playPhaseAdvance();
      initDayRound(dayIndex, targetRole, false);
      setScreenState(launchFullCentralScreen ? 'CENTRAL_SCREEN' : 'PLAYING');
    },
    [selectedRole, dayIndex, initDayRound]
  );

  // Advance to Next Phase in the 5-Phase Daily Loop (Respecting Level 1 Phase 3 Skip!)
  const handleCommitPhase = useCallback(() => {
    if (screenState !== 'PLAYING' && screenState !== 'CENTRAL_SCREEN') return;
    setIsFastForward2x(false);

    const diffCfg = DIFFICULTY_CONFIGS[difficulty];
    const currentIdx = PHASE_ORDER.indexOf(phase);

    if (currentIdx === 0) {
      // Transition Phase 1 -> Phase 2 (Day-Ahead EPEX Clearing)
      sound.playAuctionClear();
      setPhase('PHASE_2_DAY_AHEAD');
      setPhaseTimeLeft(PHASE_METADATA.PHASE_2_DAY_AHEAD.durationSec);
      const minP = Math.min(...epexPrices);
      const maxP = Math.max(...epexPrices);
      pushFeed(
        'EPEX SPOT NL',
        'SYSTEM',
        `Day-Ahead Blind Auction Cleared! Merit Order Q_S(P) = Q_D(P) range: €${minP}/MWh to €${maxP}/MWh.`,
        'SUCCESS',
        'PHASE_2_DAY_AHEAD'
      );
      emitCauseEffect(
        'EPEX SPOT Matcher',
        'SYSTEM',
        `Day-Ahead Merit Order cleared across all blocks (€${minP} to €${maxP}/MWh). Binding E-Programs locked.`,
        `Avg €${Math.round(epexPrices.reduce((a, b) => a + b, 0) / epexPrices.length)}/MWh`,
        'SUCCESS'
      );
    } else if (currentIdx === 1) {
      // On Level 1 (Starter/Trainee), skip Phase 3 (Intraday & GOPACS) and jump directly to Phase 4 (Live Delivery)!
      if (diffCfg.skipPhase3IntradayGopacs) {
        sound.playPhaseAdvance();
        setPhase('PHASE_4_REALTIME');
        setPhaseTimeLeft(PHASE_METADATA.PHASE_4_REALTIME.durationSec);
        setActiveBlockIndex(0);
        pushFeed(
          'Starter Mode Engine',
          'SYSTEM',
          'Level 1 (Starter): Phase 3 Intraday/GOPACS skipped (0% weather error). Entering Phase 4 Live 50Hz Delivery!',
          'INFO',
          'PHASE_4_REALTIME'
        );
        return;
      }

      // Transition Phase 2 -> Phase 3 (Intraday & GOPACS Congestion Management)
      sound.playAlertWarning();
      setPhase('PHASE_3_INTRADAY_GOPACS');
      setPhaseTimeLeft(PHASE_METADATA.PHASE_3_INTRADAY_GOPACS.durationSec);
      setDsoFlexAlertActive(true);
      setShakeTrigger((s) => s + 1);
      pushFeed(
        'Intraday Weather Update',
        'SYSTEM',
        `${scenario.intradayEventTitle}: ${scenario.intradayEventDescription}`,
        'WARNING',
        'PHASE_3_INTRADAY_GOPACS'
      );
      if (diffCfg.unplannedOutagesEnabled && scenario.unplannedOutageTitle) {
        pushFeed(
          'UNPLANNED GRID OUTAGE',
          'TSO',
          `Level 3 Expert Event: ${scenario.unplannedOutageTitle} (${scenario.unplannedOutageMw} MW)!`,
          'CRITICAL',
          'PHASE_3_INTRADAY_GOPACS'
        );
        emitCauseEffect(
          'TenneT Outage Alert',
          'TSO',
          `Unplanned outage: ${scenario.unplannedOutageTitle}! BRPs and TSO must rebalance.`,
          `${scenario.unplannedOutageMw} MW`,
          'CRITICAL'
        );
      }
      pushFeed(
        'GOPACS Platform',
        'DSO',
        `Liander & Enexis posted ${gopacsRequests.length} active IDCONS congestion spread requests!`,
        'CRITICAL',
        'PHASE_3_INTRADAY_GOPACS'
      );
    } else if (currentIdx === 2) {
      // Transition Phase 3 -> Phase 4 (Real-Time Delivery & Imbalance Settlement)
      sound.playPhaseAdvance();
      setPhase('PHASE_4_REALTIME');
      setPhaseTimeLeft(PHASE_METADATA.PHASE_4_REALTIME.durationSec);
      setActiveBlockIndex(0);

      if (selectedRole !== 'CSP') {
        setGopacsRequests((prev) =>
          prev.map((r, idx) =>
            idx === 0 && !r.solvedByPlayer && r.maxSpreadEurMwh >= 50
              ? { ...r, solvedByCpu: true, remainingMw: 0 }
              : r
          )
        );
      }

      pushFeed(
        'TenneT Real-Time',
        'TSO',
        'Phase 4 Live Delivery started! Clock ticking across all blocks (f_t = 50.00 + ΔP_sys / 1,000).',
        'INFO',
        'PHASE_4_REALTIME'
      );
    } else if (currentIdx === 3) {
      // Transition Phase 4 -> Phase 5 (Financial Settlement Receipt)
      sound.playAuctionClear();
      const summary = computeRoundSettlement({
        dayNumber: scenario.dayNumber,
        role: selectedRole,
        hemsResults,
        contractType,
        acceptedDsoFlexBonus,
        schedule: hemsSchedule,
        supplierState,
        cspGopacsProfitEur,
        cspSolvedCount,
        brpState,
        brpPassiveBalancingProfitEur: brpPassiveProfitEur,
        nodes,
        gopacsRequests,
        tsoState,
        epexPrices,
        seats,
        priorBatteryDegradationPct: batteryDegradationPct,
        batteryCapacityKwh,
      });
      setRoundSettlement(summary);
      setBatteryDegradationPct(summary.batteryDegradationPct);
      setCumulativeBatteryCycles((prev) => prev + summary.batteryCyclesThisRound);
      setHasUnreadKpiAlert(true);
      setRoundSummaryToast(null);
      setSettledRoundsHistory((prev) => [
        ...prev,
        {
          dayLabel: `Day ${scenario.dayNumber} (#${prev.filter((h) => h.role === selectedRole).length + 1})`,
          dayNumber: scenario.dayNumber,
          scenarioTitle: scenario.title,
          role: selectedRole,
          netCashflowEur: summary.netCashflowEur,
          kpiScore: summary.kpiScore,
          isSimulatedBaseline: false,
        },
      ]);
      setPlayerCashEur((prev) => Number((prev + summary.netCashflowEur).toFixed(2)));
      setPhase('PHASE_5_SETTLEMENT');
      setPhaseTimeLeft(PHASE_METADATA.PHASE_5_SETTLEMENT.durationSec);
      setScreenState('ROUND_SUMMARY');
    } else {
      const nextDay = (dayIndex + 1) % WEATHER_SCENARIOS.length;
      sound.playPhaseAdvance();
      initDayRound(nextDay, selectedRole, true);
      setScreenState('PLAYING');
    }
  }, [
    screenState,
    difficulty,
    phase,
    epexPrices,
    pushFeed,
    emitCauseEffect,
    scenario,
    gopacsRequests,
    selectedRole,
    hemsResults,
    contractType,
    acceptedDsoFlexBonus,
    hemsSchedule,
    supplierState,
    cspGopacsProfitEur,
    cspSolvedCount,
    brpState,
    brpPassiveProfitEur,
    nodes,
    tsoState,
    seats,
    batteryDegradationPct,
    batteryCapacityKwh,
    dayIndex,
    initDayRound,
  ]);

  const isFrequencyStableForFastForward =
    Math.abs(tsoState.systemFrequencyHz - 50) <= 0.15;

  // Automatically disengage 2x Fast-Forward if grid frequency becomes unstable or outside Phase 4
  useEffect(() => {
    if (
      isFastForward2x &&
      (phase !== 'PHASE_4_REALTIME' || !isFrequencyStableForFastForward)
    ) {
      setIsFastForward2x(false);
    }
  }, [isFastForward2x, phase, isFrequencyStableForFastForward]);

  // Real-time simulation loop during PLAYING or CENTRAL_SCREEN (doubles tick speed to 500ms in Phase 4 when 2x Fast-Forward is active and frequency is stable)
  useEffect(() => {
    if (screenState !== 'PLAYING' && screenState !== 'CENTRAL_SCREEN') return;

    const tickDelayMs =
      phase === 'PHASE_4_REALTIME' &&
      isFastForward2x &&
      isFrequencyStableForFastForward
        ? 500
        : 1000;

    const timer = setInterval(() => {
      setTickCounter((t) => t + 1);

      setPhaseTimeLeft((prev) => {
        if (prev <= 1) {
          handleCommitPhase();
          return 0;
        }
        return prev - 1;
      });

      const imb = computeTenneTImbalanceTick(
        scenario,
        activeBlockIndex,
        epexPrices[activeBlockIndex] ?? 65,
        brpState.liveOverrideMw,
        tsoState.manualMfrrdaActivatedMw,
        tsoState.autoAfrrEnabled,
        tickCounter,
        difficulty
      );

      setTsoState((prev) => ({
        ...prev,
        systemFrequencyHz: imb.frequencyHz,
        currentRegulationState: imb.regulationState,
        liveImbalancePriceEurMwh: imb.imbalancePriceEurMwh,
        liveSystemImbalanceMw: imb.systemImbalanceMw,
      }));

      if (phase === 'PHASE_4_REALTIME') {
        sound.playTick(imb.regulationState === 2);
        setActiveBlockIndex((prevBlock) => (prevBlock + 1) % 8);

        if (brpState.liveOverrideMw !== 0) {
          const helpsGrid =
            (imb.systemImbalanceMw < 0 && brpState.liveOverrideMw > 0) ||
            (imb.systemImbalanceMw > 0 && brpState.liveOverrideMw < 0);
          const deltaProfit =
            imb.regulationState === 2
              ? -Math.abs(brpState.liveOverrideMw) * 28
              : helpsGrid
              ? Math.abs(brpState.liveOverrideMw) * 42
              : -Math.abs(brpState.liveOverrideMw) * 19;
          setBrpPassiveProfitEur((p) => p + deltaProfit);
        }
      }
    }, tickDelayMs);

    return () => clearInterval(timer);
  }, [
    screenState,
    phase,
    isFastForward2x,
    isFrequencyStableForFastForward,
    scenario,
    activeBlockIndex,
    epexPrices,
    brpState.liveOverrideMw,
    tsoState.manualMfrrdaActivatedMw,
    tsoState.autoAfrrEnabled,
    tickCounter,
    difficulty,
    handleCommitPhase,
  ]);

  // Keyboard Shortcuts (1-8 Time Blocks, M Full-Page Central Screen Toggle, Space Commit Phase, Esc Pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }

      if (screenState === 'TITLE_MENU' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleStartGame();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (isGddModalOpen) {
          setIsGddModalOpen(false);
        } else if (screenState === 'PLAYING' || screenState === 'CENTRAL_SCREEN') {
          setScreenState('PAUSED');
        } else if (screenState === 'PAUSED') {
          setScreenState('PLAYING');
        }
        return;
      }

      if (screenState === 'PLAYING' || screenState === 'CENTRAL_SCREEN') {
        if (e.key >= '1' && e.key <= '8') {
          const idx = Number(e.key) - 1;
          sound.playClick(520 + idx * 30);
          setActiveBlockIndex(idx);
        } else if (e.key === 'm' || e.key === 'M') {
          sound.playClick();
          setScreenState((prev) =>
            prev === 'CENTRAL_SCREEN' ? 'PLAYING' : 'CENTRAL_SCREEN'
          );
        } else if (e.key === ' ') {
          e.preventDefault();
          handleCommitPhase();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screenState, isGddModalOpen, handleStartGame, handleCommitPhase]);

  // Role Action Handlers with Live Cause & Effect Ticker Ripples
  const handleUpdateHemsBlock = (
    blockIndex: number,
    patch: Partial<HemsBlockSchedule>
  ) => {
    sound.playClick();
    setHemsSchedule((prev) =>
      prev.map((item, idx) => (idx === blockIndex ? { ...item, ...patch } : item))
    );

    const bLabel = TIME_BLOCKS[blockIndex]?.shortLabel || '12–15';
    if (patch.solarCurtail !== undefined) {
      const mwShift = householdKwToClusterMw(8.0 * scenario.solarProfile[blockIndex]);
      emitCauseEffect(
        'EndUser_Lisa (×2,500)',
        'END_USER',
        patch.solarCurtail
          ? `Turned OFF solar inverters in Block ${bLabel}! (-${mwShift} MW export relief in Gelderland)`
          : `Re-enabled solar export in Block ${bLabel} (+${mwShift} MW solar feed-in)`,
        patch.solarCurtail ? `-${mwShift} MW Node East` : `+${mwShift} MW Node East`,
        patch.solarCurtail ? 'SUCCESS' : 'INFO'
      );
    } else if (patch.evMode !== undefined) {
      emitCauseEffect(
        'EndUser_Lisa (×2,500)',
        'END_USER',
        `Switched 2,500-home EV fleet in Block ${bLabel} to ${patch.evMode} (${
          patch.evMode === 'CHARGE_11KW'
            ? '+27.5 MW load spike'
            : patch.evMode === 'V2G_DISCHARGE_11KW'
            ? '-27.5 MW V2G grid injection'
            : '0 MW idle'
        }).`,
        patch.evMode === 'CHARGE_11KW' ? '+27.5 MW Load' : '-27.5 MW V2G',
        patch.evMode === 'V2G_DISCHARGE_11KW' ? 'SUCCESS' : 'WARNING'
      );
    }
  };

  const handleAutoOptimizeHems = () => {
    sound.playGopacsMatch();
    let cheapestNight = 1;
    if (epexPrices[0] < epexPrices[1]) cheapestNight = 0;

    let cheapestAny = 4;
    epexPrices.forEach((p, idx) => {
      if (p < epexPrices[cheapestAny]) cheapestAny = idx;
    });

    setHemsSchedule(
      TIME_BLOCKS.map((b, i) => {
        const epex = epexPrices[i];
        const shouldCurtailSolar =
          b.isSolarPeak &&
          ((contractType === 'FIXED' && i === 4 && difficulty > 1) ||
            (contractType !== 'FIXED' && epex < -25));

        return {
          blockIndex: i,
          solarCurtail: shouldCurtailSolar,
          batteryMode:
            epex < 15
              ? 'CHARGE'
              : b.isEveningPeak || epex > 130
              ? 'DISCHARGE'
              : 'AUTO_SELF',
          evMode: b.evAway
            ? 'AWAY'
            : i === cheapestNight || i === 0
            ? 'CHARGE_11KW'
            : i === 6 && epex > 135
            ? 'V2G_DISCHARGE_11KW'
            : 'IDLE',
          heatPumpOn: i === 1 || i === 3 || i === 4 || i === 7,
          laundryOn: i === cheapestAny,
        };
      })
    );
    setSmartLoadBalancer(true);
    pushFeed(
      'AI HEMS Optimizer',
      'END_USER',
      'Optimized 8-block home schedule: EV charging shifted to night trough, midday pre-heating enabled, and 3×25A load balancer armed.',
      'SUCCESS'
    );
    emitCauseEffect(
      'EndUser_Lisa (×2,500)',
      'END_USER',
      'Activated Smart HEMS Auto-Optimization across 2,500 homes: shifted EV load to night wind trough & enabled V2G evening discharge.',
      'Node East -32 MW Peak',
      'SUCCESS'
    );
  };

  const handleAcceptDsoFlexBonus = () => {
    sound.playGopacsMatch();
    setAcceptedDsoFlexBonus(true);
    setHemsSchedule((prev) =>
      prev.map((s, idx) =>
        idx === 6
          ? {
              ...s,
              batteryMode: 'DISCHARGE',
              evMode: 'V2G_DISCHARGE_11KW',
              heatPumpOn: false,
              laundryOn: false,
            }
          : idx === 4
          ? { ...s, heatPumpOn: true }
          : s
      )
    );
    pushFeed(
      'Liander DSO / CSP',
      'DSO',
      'End User accepted Duiven-Zuid Flex Request! Block 18–21 set to discharge (+€12.50 bonus credited).',
      'SUCCESS'
    );
    emitCauseEffect(
      'EndUser_Lisa ↔ DSO_Liander',
      'END_USER',
      'Accepted Duiven-Zuid 18:00–21:00 Flex Request! 2,500 homes discharging V2G & Batteries.',
      'Node East -40 MW Saved!',
      'SUCCESS'
    );
  };

  const handleSolveGopacsRequest = (reqId: string, counterNodeId: GridNodeId) => {
    const targetReq = gopacsRequests.find((r) => r.id === reqId);
    if (!targetReq || targetReq.solvedByPlayer || targetReq.solvedByCpu) return;

    sound.playGopacsMatch();
    setShakeTrigger((s) => s + 1);
    const profit = Math.round(
      targetReq.requiredMw * 3 * (targetReq.maxSpreadEurMwh - 18)
    );

    setGopacsRequests((prev) =>
      prev.map((r) =>
        r.id === reqId ? { ...r, solvedByPlayer: true, remainingMw: 0 } : r
      )
    );

    // Relieve congestion on the target DSO node AND apply opposite leg on counterNodeId
    setBaseNodes((prev) =>
      prev.map((n) => {
        if (n.id === targetReq.nodeId) {
          const updatedFlows = [...n.actualFlowMw];
          const cur = updatedFlows[targetReq.blockIndex];
          updatedFlows[targetReq.blockIndex] =
            cur > 0
              ? Math.max(0, cur - targetReq.requiredMw)
              : Math.min(0, cur + targetReq.requiredMw);
          return { ...n, actualFlowMw: updatedFlows };
        }
        if (n.id === counterNodeId) {
          const updatedFlows = [...n.actualFlowMw];
          const cur = updatedFlows[targetReq.blockIndex];
          const deltaB =
            targetReq.direction === 'REDUCE_GENERATION_OR_INCREASE_LOAD'
              ? targetReq.requiredMw
              : -targetReq.requiredMw;
          updatedFlows[targetReq.blockIndex] = cur + deltaB;
          return { ...n, actualFlowMw: updatedFlows };
        }
        return n;
      })
    );

    setCspGopacsProfitEur((p) => p + profit);
    setCspSolvedCount((c) => c + 1);
    pushFeed(
      'GOPACS IDCONS Matcher',
      'CSP',
      `Balanced Pair Matched! ${targetReq.requiredMw} MW relieved in ${targetReq.nodeName} paired with opposite dispatch in ${counterNodeId.replace('NODE_', '')}. National balance = 0.0 MW (+€${profit.toLocaleString()}).`,
      'SUCCESS'
    );
    emitCauseEffect(
      'CSP_Mark ↔ DSO_Sanne',
      'CSP',
      `Matched GOPACS IDCONS order in Block ${targetReq.blockLabel}: ${targetReq.requiredMw} MW in ${targetReq.nodeName} paired with ${counterNodeId.replace('NODE_', '')}.`,
      `ΔNational = 0 MW · +€${profit.toLocaleString()}`,
      'SUCCESS'
    );
  };

  const handleAddEpexBid = (newBid: Omit<EpexBid, 'id'>) => {
    sound.playClick(680);
    setPlayerEpexBids((prev) => [
      ...prev,
      { ...newBid, id: `bid-${Date.now()}` },
    ]);
    pushFeed(
      'EPEX Order Desk',
      'BRP',
      `Submitted ${newBid.type} bid: ${newBid.volumeMw} MW @ €${newBid.priceEurMwh}/MWh for Block ${TIME_BLOCKS[newBid.blockIndex].shortLabel}.`,
      'INFO'
    );
    emitCauseEffect(
      'BRP_Kevin',
      'BRP',
      `Posted EPEX ${newBid.type} bid: ${newBid.volumeMw} MW @ €${newBid.priceEurMwh}/MWh in Block ${TIME_BLOCKS[newBid.blockIndex].shortLabel}.`,
      `${newBid.volumeMw} MW Bid`,
      'INFO'
    );
  };

  const handleFillIntradayOrder = (orderId: string) => {
    const ord = intradayOrders.find((o) => o.id === orderId);
    if (!ord || ord.filled) return;
    sound.playGopacsMatch();
    setIntradayOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, filled: true } : o))
    );
    setBrpState((prev) => {
      const nextId = [...prev.intradayNetMw];
      nextId[ord.blockIndex] += ord.side === 'BUY' ? -ord.volumeMw : ord.volumeMw;
      return { ...prev, intradayNetMw: nextId };
    });
    setBrpPassiveProfitEur((p) => p + ord.volumeMw * 18);
    pushFeed(
      'Intraday Continuous Book',
      'BRP',
      `Filled ${ord.side} ${ord.volumeMw} MW @ €${ord.priceEurMwh}/MWh in Block ${TIME_BLOCKS[ord.blockIndex].shortLabel} against ${ord.owner}.`,
      'SUCCESS'
    );
    emitCauseEffect(
      'BRP_Kevin',
      'BRP',
      `Traded ${ord.volumeMw} MW Intraday @ €${ord.priceEurMwh}/MWh in Block ${TIME_BLOCKS[ord.blockIndex].shortLabel} to fix portfolio imbalance.`,
      `+${ord.volumeMw} MW Hedged`,
      'SUCCESS'
    );
  };

  const handleIssueCbcContract = (nodeId: GridNodeId) => {
    sound.playClick(640);
    setBaseNodes((prev) =>
      prev.map((n) => {
        if (n.id === nodeId) {
          const reduced = n.actualFlowMw.map((f) =>
            f > 0 ? Math.max(0, f - 35) : Math.min(0, f + 35)
          );
          return {
            ...n,
            cbcCappedMw: n.cbcCappedMw + 35,
            actualFlowMw: reduced,
          };
        }
        return n;
      })
    );
    pushFeed(
      'DSO Congestion Desk',
      'DSO',
      `Issued Capacity Limiting Contract (CBC) in ${nodeId.replace('NODE_', '')}: Peak flow reduced by 35 MW across all blocks.`,
      'SUCCESS'
    );
    emitCauseEffect(
      'DSO_Sanne',
      'DSO',
      `Activated Capacity Limiting Contract (CBC) in ${nodeId.replace('NODE_', '')}, capping industrial peak draw by 35 MW.`,
      '-35 MW Peak Cap',
      'SUCCESS'
    );
  };

  const handleUpgradeTransformer = (nodeId: GridNodeId) => {
    sound.playAuctionClear();
    setNodeUpgrades((prev) => ({ ...prev, [nodeId]: (prev[nodeId] || 0) + 1 }));
    setBaseNodes((prev) =>
      prev.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              thermalLimitMw: n.thermalLimitMw + 75,
              upgradeLevel: n.upgradeLevel + 1,
              waitingListConnections: Math.max(0, n.waitingListConnections - 12),
            }
          : n
      )
    );
    pushFeed(
      'DSO Grid Expansion',
      'DSO',
      `Upgraded 150/50kV Substation in ${nodeId.replace('NODE_', '')} (+75 MW thermal capacity, 12 queued connections cleared).`,
      'SUCCESS'
    );
  };

  const handleBoostGopacsBounty = (reqId: string, extraEur: number) => {
    sound.playGopacsMatch();
    setGopacsRequests((prev) =>
      prev.map((r) =>
        r.id === reqId
          ? {
              ...r,
              maxSpreadEurMwh: r.maxSpreadEurMwh + extraEur,
              solvedByCpu: true,
              remainingMw: 0,
            }
          : r
      )
    );
    const req = gopacsRequests.find((r) => r.id === reqId);
    if (req) {
      setBaseNodes((prev) =>
        prev.map((n) => {
          if (n.id === req.nodeId) {
            const nextFlows = [...n.actualFlowMw];
            const cur = nextFlows[req.blockIndex];
            nextFlows[req.blockIndex] =
              cur > 0 ? Math.max(0, cur - req.requiredMw) : Math.min(0, cur + req.requiredMw);
            return { ...n, actualFlowMw: nextFlows };
          }
          return n;
        })
      );
      pushFeed(
        'CPU Sympower CSP',
        'CSP',
        `CPU CSP accepted boosted GOPACS bounty (€${req.maxSpreadEurMwh + extraEur}/MWh) and relieved ${req.requiredMw} MW in ${req.nodeName}!`,
        'SUCCESS'
      );
      emitCauseEffect(
        'DSO_Sanne ↔ CPU_CSP',
        'DSO',
        `Transformer load in ${req.nodeName} dropped into safe zone after €${req.maxSpreadEurMwh + extraEur}/MWh GOPACS bounty!`,
        `-${req.requiredMw} MW Relieved`,
        'SUCCESS'
      );
    }
  };

  const currentRoleDef =
    ROLE_DEFINITIONS.find((r) => r.id === selectedRole) || ROLE_DEFINITIONS[0];
  const avgEpex = Math.round(
    epexPrices.reduce((a, b) => a + b, 0) / epexPrices.length
  );
  const eastLoadPct = useMemo(() => {
    const east = nodes.find((n) => n.id === 'NODE_EAST') || nodes[1];
    const flow = Math.abs(east.actualFlowMw[activeBlockIndex] ?? 0);
    return Math.round((flow / east.thermalLimitMw) * 100);
  }, [nodes, activeBlockIndex]);

  const roleHistory5Days = useMemo(() => {
    const baseline = createBaselineHistoricalPerformance(selectedRole);
    const playedForRole = settledRoundsHistory.filter((h) => h.role === selectedRole);
    return [...baseline, ...playedForRole].slice(-5);
  }, [selectedRole, settledRoundsHistory]);

  const rolling5DayAvgKpi = useMemo(() => {
    if (roleHistory5Days.length === 0) return 75;
    return Math.round(
      roleHistory5Days.reduce((acc, item) => acc + item.kpiScore, 0) /
        roleHistory5Days.length
    );
  }, [roleHistory5Days]);

  const handleShowKpiToast = useCallback(() => {
    if (!roundSettlement) return;
    sound.playClick(740);
    setHasUnreadKpiAlert(false);
    const currentKpi = roundSettlement.kpiScore;
    const delta = currentKpi - rolling5DayAvgKpi;
    const comparisonWord =
      delta > 0
        ? `+${delta} pts ABOVE`
        : delta < 0
        ? `${delta} pts BELOW`
        : 'EXACTLY ON PAR WITH';

    const feedback =
      delta >= 5
        ? 'Outperforming your 5-day benchmark! Strong price-responsive dispatch and grid compliance.'
        : delta >= 0
        ? 'Steady execution above your 5-day rolling benchmark. Reset battery degradation to push even higher.'
        : 'Below your 5-day rolling average. Check peak transformer/fuse loads and battery degradation penalties.';

    setRoundSummaryToast({
      title: `KPI Benchmark Alert: ${currentKpi} pts vs. ${rolling5DayAvgKpi} pts (5-Day Avg)`,
      message: `Current round KPI is ${comparisonWord} your 5-day rolling average (${rolling5DayAvgKpi} pts). ${feedback}`,
      deltaKpi: delta,
    });
  }, [roundSettlement, rolling5DayAvgKpi]);

  const handlePurchaseBatteryMaintenance = useCallback(() => {
    sound.playAuctionClear();
    const maintenanceCostEur = selectedRole === 'END_USER' ? 15 : 1500;
    const recoveredPts = roundSettlement
      ? Math.abs(roundSettlement.degradationKpiImpact)
      : Math.round(batteryDegradationPct * 10);

    setPlayerCashEur((prev) => Number((prev - maintenanceCostEur).toFixed(2)));
    setBatteryDegradationPct(0);
    setCumulativeBatteryCycles(0);

    if (roundSettlement && roundSettlement.degradationKpiImpact < 0) {
      const restoredScore = Math.min(100, roundSettlement.kpiScore + recoveredPts);
      setRoundSettlement({
        ...roundSettlement,
        kpiScore: restoredScore,
        kpiPassed: restoredScore >= 65,
        batteryDegradationPct: 0,
        degradationKpiImpact: 0,
      });
      setSettledRoundsHistory((prev) => {
        if (prev.length === 0) return prev;
        const copy = [...prev];
        copy[copy.length - 1] = {
          ...copy[copy.length - 1],
          kpiScore: restoredScore,
        };
        return copy;
      });
    }

    setRoundSummaryToast({
      title: 'Battery Maintenance Complete — Degradation Reset to 0.0%',
      message: `Cell balancing & thermal calibration restored 100.0% State-of-Health (-€${maintenanceCostEur.toLocaleString()}). Recovered +${recoveredPts} KPI pts and eliminated degradation drag for upcoming rounds!`,
      deltaKpi: recoveredPts,
    });
  }, [selectedRole, roundSettlement, batteryDegradationPct]);

  const isCriticalFrequencyInstability =
    Math.abs(tsoState.systemFrequencyHz - 50) > 0.2;

  // ============================================================================
  // TITLE SCREEN (Full-Viewport Game Shell with Difficulty, Multiplayer & Roles)
  // ============================================================================
  if (screenState === 'TITLE_MENU') {
    const activePreset =
      MULTIPLAYER_PRESETS.find((p) => p.id === activePresetId) ||
      MULTIPLAYER_PRESETS[0];

    return (
      <div className="relative h-screen w-screen overflow-y-auto bg-[#0B0F17] text-slate-100 select-none flex flex-col justify-between">
        {/* Background Live Atmospheric Grid Map */}
        <div className="pointer-events-none fixed inset-0 opacity-25">
          <GridMapCanvas
            nodes={nodes}
            activeBlockIndex={activeBlockIndex}
            selectedNodeId={selectedNodeId}
            onSelectNode={() => {}}
            frequencyHz={50.0}
            regulationState={1}
            imbalancePriceEurMwh={84}
            isRealtimePhase={false}
            shakeTrigger={0}
            compact={true}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B0F17]/90 via-[#0B0F17]/65 to-[#0B0F17]" />
        </div>

        {/* Top Utility Controls */}
        <div className="relative z-10 flex items-center justify-between px-8 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold tracking-wider text-amber-400">
              TENNET 380kV · EPEX SPOT · GOPACS · 14-SEAT MULTIPLAYER (M_SCALE = 2,500x)
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-mono">
              <Radio className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-slate-400">ROOM CODE:</span>
              <input
                type="text"
                value={roomCode}
                maxLength={6}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                className="w-14 bg-transparent font-bold text-white focus:outline-none uppercase"
              />
            </div>
            <button
              onClick={() => setIsGddModalOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white transition-colors"
            >
              <BookOpen className="h-4 w-4 text-sky-400" />
              <span>GDD, Multiplayer &amp; Math Spec</span>
            </button>
            <button
              onClick={() => setIsMuted(sound.toggleMute())}
              className="rounded-lg border border-slate-700 bg-slate-900/90 p-2 text-slate-300 hover:text-white transition-colors"
              aria-label="Toggle audio"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Center Hero Lockup, Difficulty Progression, Multiplayer Setup & 6-Role Grid */}
        <div className="relative z-10 mx-auto max-w-6xl w-full px-6 py-4 my-auto space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <svg
                viewBox="0 0 540 72"
                className="h-14 md:h-16 w-auto"
                role="img"
                aria-label="GridLock NL Title Lockup"
              >
                <defs>
                  <linearGradient id="gridlockGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#F8FAFC" />
                    <stop offset="65%" stopColor="#38BDF8" />
                    <stop offset="100%" stopColor="#F59E0B" />
                  </linearGradient>
                </defs>
                <path
                  d="M12 56 L28 12 L44 56 M18 41 L38 41 M22 27 L34 27 M4 35 Q 16 15, 28 35 T 52 35"
                  stroke="#F59E0B"
                  strokeWidth="3"
                  fill="none"
                  strokeLinecap="round"
                />
                <text
                  x="66"
                  y="46"
                  fill="url(#gridlockGrad)"
                  fontFamily="'Plus Jakarta Sans', sans-serif"
                  fontWeight="800"
                  fontSize="44"
                  letterSpacing="-1.5"
                >
                  GRIDLOCK NL
                </text>
                <text
                  x="68"
                  y="65"
                  fill="#94A3B8"
                  fontFamily="'JetBrains Mono', monospace"
                  fontWeight="600"
                  fontSize="11.5"
                  letterSpacing="2.2"
                >
                  DUTCH ELECTRICITY MARKET · SINGLE &amp; 2–10 PLAYER SIMULATION
                </text>
              </svg>
            </div>

            {/* Weather Scenario Selector */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0F172A]/95 p-2">
              {WEATHER_SCENARIOS.map((scen, idx) => (
                <button
                  key={scen.dayNumber}
                  onClick={() => {
                    sound.playClick();
                    setDayIndex(idx);
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-left text-xs transition-all ${
                    dayIndex === idx
                      ? 'border-amber-400 bg-amber-500/15 text-white font-bold'
                      : 'border-slate-800 bg-[#0B0F17] text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div>Day {scen.dayNumber}</div>
                  <div className="text-[10px] font-mono text-slate-400">
                    ☀️{scen.forecastSunPct}% 💨{scen.forecastWindPct}%
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* ================================================================ */}
          {/* NEW: 4-LEVEL STEP-BY-STEP VISUAL LEARNING PROGRESSION            */}
          {/* ================================================================ */}
          <div className="rounded-2xl border border-emerald-500/40 bg-[#0F172A]/95 p-4 space-y-3 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono font-bold uppercase text-emerald-400">
                  1. Step-by-Step Visual Learning Progression (1 Market at a Time · Zero Walls of Text)
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Learn by touching <strong>4 Tactile Visual Metaphors</strong> while preserving exact Dutch grid physics (<code className="text-sky-300">f_t = 50.00 + ΔP_sys / 1,000</code>).
                </p>
              </div>
              <span className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 text-xs font-mono font-bold text-emerald-300">
                3–4 Mins / Level · 1 to 3 Players
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                {
                  lvl: 1 as LearningLevel,
                  diff: 1 as DifficultyLevel,
                  badge: '🟢 LEVEL 1',
                  title: 'Day-Ahead Market',
                  subtitle: '"The Sunny Bargain"',
                  metaphor: '🧱 Energy Bucket & Lego Bricks',
                  desc: '100% sure weather, 4 big time slots. Stack green €0 bricks & drag EV 🚗 to Afternoon!',
                },
                {
                  lvl: 2 as LearningLevel,
                  diff: 2 as DifficultyLevel,
                  badge: '🟡 LEVEL 2',
                  title: '+ Imbalance Market',
                  subtitle: '"The Cloud Surprise"',
                  metaphor: '⚖️ Giant 50.00 Hz Seesaw',
                  desc: 'Storm cloud shatters 1 Solar brick! Level the 50 Hz Seesaw with backup rockets or home batteries.',
                },
                {
                  lvl: 3 as LearningLevel,
                  diff: 2 as DifficultyLevel,
                  badge: '🟠 LEVEL 3',
                  title: '+ Intraday Market',
                  subtitle: '"The Fix-It Shop"',
                  metaphor: '📐 Ghost Blueprint & Swap Board',
                  desc: 'Weather radar updates 2h early! Drag a €60 brick off the Swap Board to fix your red hole.',
                },
                {
                  lvl: 4 as LearningLevel,
                  diff: 3 as DifficultyLevel,
                  badge: '🔴 LEVEL 4',
                  title: '+ Grid Congestion',
                  subtitle: '"Master of the Grid"',
                  metaphor: '🔌 Glowing Pipes & GOPACS Magnet',
                  desc: 'East Pipe overloads (5/3 Bricks)! Snap the Two-Ended Magnet (-2 East / +2 West) to claim €50.',
                },
              ].map((card) => {
                const active = learningLevel === card.lvl && uiMode === 'VISUAL_STEP_BY_STEP';
                return (
                  <div
                    key={card.lvl}
                    onClick={() => {
                      sound.playClick();
                      setLearningLevel(card.lvl);
                      setDifficulty(card.diff);
                      setUiMode('VISUAL_STEP_BY_STEP');
                    }}
                    className={`cursor-pointer rounded-xl border p-3 transition-all flex flex-col justify-between ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/15 shadow-lg ring-1 ring-emerald-400/50'
                        : 'border-slate-800 bg-[#0B0F17] hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs font-mono font-extrabold">
                        <span className="text-white">{card.badge}</span>
                        <span className="text-emerald-300">{card.subtitle}</span>
                      </div>
                      <div className="text-sm font-extrabold text-white mt-1">{card.title}</div>
                      <div className="text-[11px] font-mono font-bold text-amber-300 mt-0.5">
                        {card.metaphor}
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1.5 leading-snug">{card.desc}</p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setLearningLevel(card.lvl);
                        setDifficulty(card.diff);
                        setUiMode('VISUAL_STEP_BY_STEP');
                        handleStartGame(selectedRole, false);
                      }}
                      className={`mt-3 w-full rounded-lg py-1.5 text-xs font-extrabold transition-colors ${
                        active
                          ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      Play {card.badge} →
                    </button>
                  </div>
                );
              })}
            </div>

            {/* 3 Core Archetypes Bar (1 to 3 Players) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
              {[
                {
                  role: 'END_USER' as PlayerRole,
                  icon: '🏠',
                  name: 'Player 1: Smart Household (Demand)',
                  desc: 'Drag EV 🚗, Laundry 🧺, Heat Pump 🌡️ & Home Battery 🔋 across the 4 time slots.',
                },
                {
                  role: 'BRP' as PlayerRole,
                  icon: '⚡',
                  name: 'Player 2: Power Producer (Supply)',
                  desc: 'Stack Solar/Wind 🟢 & Gas 🟠 bricks into the Day-Ahead Bucket & repair your Ghost Blueprint.',
                },
                {
                  role: 'TSO' as PlayerRole,
                  icon: '⚖️',
                  name: 'Player 3: Grid Guardian (50Hz & Pipes)',
                  desc: 'Balance the 50.00 Hz Seesaw, fire backup turbines 🚀, and snap the GOPACS Magnet 🧲.',
                },
              ].map((arch) => {
                const isSel = selectedRole === arch.role;
                return (
                  <div
                    key={arch.role}
                    onClick={() => {
                      sound.playClick();
                      setSelectedRole(arch.role);
                    }}
                    className={`cursor-pointer rounded-xl border p-2.5 transition-all flex items-start gap-2.5 ${
                      isSel
                        ? 'border-sky-400 bg-sky-500/15'
                        : 'border-slate-800 bg-[#0B0F17]/90 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xl">{arch.icon}</span>
                    <div>
                      <div className="text-xs font-extrabold text-white">{arch.name}</div>
                      <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{arch.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Toggle for Advanced 6-Role & 14-Seat Multiplayer Setup */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => {
                sound.playClick();
                setShowProLobbyConfig((v) => !v);
              }}
              className="text-xs font-mono font-bold text-sky-400 hover:text-sky-300 underline"
            >
              {showProLobbyConfig
                ? '▼ Hide Advanced 6-Role Pro Control Room & 14-Seat Lobby Setup'
                : '▶ Show Advanced 6-Role Pro Control Room & 14-Seat Lobby Setup'}
            </button>
            <span className="text-xs font-mono text-slate-400">
              M_scale = {M_SCALE_HOUSEHOLDS.toLocaleString()} Homes · K_f = 1,000 MW/Hz
            </span>
          </div>

          {showProLobbyConfig && (
            <div className="space-y-3">
              {/* Row: 3 Difficulty Levels + 2-to-10 Player Hybrid Lobby Preset Selector */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0F172A]/95 p-3.5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase text-emerald-400">
                    Pro Mode Difficulty Progression (Starter → Market Master)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {([1, 2, 3] as DifficultyLevel[]).map((lvl) => {
                      const cfg = DIFFICULTY_CONFIGS[lvl];
                      const active = difficulty === lvl;
                      return (
                        <button
                          key={lvl}
                          onClick={() => {
                            sound.playClick();
                            setDifficulty(lvl);
                          }}
                          className={`rounded-lg border p-2.5 text-left transition-all ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/15 text-white'
                              : 'border-slate-800 bg-[#0B0F17] text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <div className="text-xs font-bold text-white">{cfg.name}</div>
                          <div className="text-[10px] font-mono text-emerald-300 mt-0.5">
                            {cfg.timeBlocksCount} Blocks · ±{cfg.weatherUncertaintyPct}% Err
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0F172A]/95 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono font-bold uppercase text-sky-400">
                      Multiplayer Scaling Preset (14 Active Seats)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {MULTIPLAYER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        onClick={() => handleApplyPreset(preset.id)}
                        className={`rounded border px-2.5 py-1 text-xs font-semibold transition-all ${
                          activePresetId === preset.id
                            ? 'border-sky-400 bg-sky-500/20 text-white font-bold'
                            : 'border-slate-800 bg-[#0B0F17] text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        {preset.playerCountLabel}
                      </button>
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    <strong className="text-white">{activePreset.modeName}:</strong>{' '}
                    <span className="text-sky-300">{activePreset.humanRolesSummary}</span>
                  </div>
                </div>
              </div>

              {/* 6-Role Dutch Electricity Value Chain Selection Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {ROLE_DEFINITIONS.map((role) => {
                  const isSelected = selectedRole === role.id;
                  return (
                    <div
                      key={role.id}
                      onClick={() => {
                        sound.playClick();
                        setSelectedRole(role.id);
                      }}
                      className={`cursor-pointer rounded-xl border p-3 transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'border-sky-400 bg-sky-500/15 shadow-lg'
                          : 'border-slate-800 bg-[#0F172A]/90 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-white">{role.title}</span>
                          <span className="font-mono text-xs text-amber-400">
                            {'★'.repeat(role.difficulty)}
                            {'☆'.repeat(5 - role.difficulty)}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-sky-400 mt-0.5">
                          {role.dutchTitle} · {role.entityExample}
                        </div>
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono">
                        <span className="text-slate-400 truncate">{role.primaryUiParadigm}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setUiMode('PRO_CONTROL_ROOM');
                            handleStartGame(role.id);
                          }}
                          className="px-2.5 py-1 rounded font-sans font-bold bg-slate-800 text-slate-200 hover:bg-amber-500 hover:text-slate-950 transition-colors"
                        >
                          Open Pro Desk →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Primary Start CTA, Pro Mode Toggle & Full-Page Central Screen Launcher */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0F172A]/95 px-6 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => {
                  sound.playClick();
                  setIsGameMaster((gm) => !gm);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-all ${
                  isGameMaster
                    ? 'border-amber-400 bg-amber-500 text-slate-950 shadow'
                    : 'border-slate-700 bg-[#0B0F17] text-slate-300 hover:border-amber-400/60'
                }`}
              >
                {isGameMaster ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>
                  {isGameMaster ? 'Game Master Mode: ON' : 'Game Master Role Control'}
                </span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => {
                  handleStartGame(selectedRole, true);
                }}
                className="flex items-center gap-2 rounded-xl border border-sky-500/50 bg-sky-500/15 px-3.5 py-2.5 text-xs font-bold text-sky-300 hover:bg-sky-500/25 transition-colors whitespace-nowrap shrink-0"
              >
                <Globe className="h-4 w-4" />
                <span>World Map Screen</span>
              </button>
              <button
                onClick={() => {
                  setUiMode('PRO_CONTROL_ROOM');
                  handleStartGame(selectedRole, false);
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Layers className="h-4 w-4 text-amber-400" />
                <span>Open Pro 6-Role Desk</span>
              </button>
              <button
                onClick={() => {
                  setUiMode('VISUAL_STEP_BY_STEP');
                  handleStartGame(selectedRole, false);
                }}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:brightness-110 transition-all shadow-lg whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Level {learningLevel} Visual Game (Enter)</span>
              </button>
            </div>
          </div>
        </div>

        <GddSummaryModal
          isOpen={isGddModalOpen}
          onClose={() => setIsGddModalOpen(false)}
        />
      </div>
    );
  }

  // ============================================================================
  // STANDALONE FULL-PAGE CENTRAL MARKET SCREEN (WORLD VIEW BIG SCREEN)
  // ============================================================================
  if (screenState === 'CENTRAL_SCREEN') {
    return (
      <CentralMarketMonitor
        roomCode={roomCode}
        onChangeRoomCode={setRoomCode}
        wsConnected={wsConnected}
        difficulty={difficulty}
        onChangeDifficulty={(lvl) => {
          sound.playClick();
          setDifficulty(lvl);
        }}
        seats={seats}
        onClaimSeat={handleClaimSeat}
        onApplyPreset={handleApplyPreset}
        activePresetId={activePresetId}
        scenario={scenario}
        phase={phase}
        phaseTimeLeft={phaseTimeLeft}
        onCommitPhase={handleCommitPhase}
        activeBlockIndex={activeBlockIndex}
        onSelectBlock={(i) => {
          sound.playClick();
          setActiveBlockIndex(i);
        }}
        epexPrices={epexPrices}
        tsoState={tsoState}
        nodes={nodes}
        selectedNodeId={selectedNodeId}
        onSelectNode={(nid) => {
          sound.playClick();
          setSelectedNodeId(nid);
        }}
        causeEffectTicker={causeEffectTicker}
        hemsResults={hemsResults}
        gopacsRequests={gopacsRequests}
        shakeTrigger={shakeTrigger}
        isGameMaster={isGameMaster}
        onToggleGameMaster={() => {
          sound.playClick();
          setIsGameMaster((gm) => !gm);
        }}
        onGameMasterChangePlayerRole={handleGameMasterChangePlayerRole}
        activePlayerRole={selectedRole}
        onOpenPersonalDesk={() => {
          sound.playClick();
          setScreenState('PLAYING');
        }}
        onReturnTitle={() => {
          sound.playClick();
          setScreenState('TITLE_MENU');
        }}
        isFastForward2x={isFastForward2x}
        onToggleFastForward2x={() => {
          if (!isFrequencyStableForFastForward) return;
          sound.playClick(780);
          setIsFastForward2x((f) => !f);
        }}
        isFrequencyStableForFastForward={isFrequencyStableForFastForward}
      />
    );
  }

  // ============================================================================
  // NEW: VISUAL-FIRST STEP-BY-STEP GAMEPLAY BOARD (Levels 1 to 4)
  // ============================================================================
  if (screenState === 'PLAYING' && uiMode === 'VISUAL_STEP_BY_STEP') {
    return (
      <>
        <VisualStepByStepBoard
          learningLevel={learningLevel}
          onSelectLearningLevel={(lvl) => {
            setLearningLevel(lvl);
            setDifficulty(lvl === 1 ? 1 : lvl === 4 ? 3 : 2);
          }}
          difficulty={difficulty}
          onChangeDifficulty={setDifficulty}
          scenario={scenario}
          dayIndex={dayIndex}
          onSelectDay={(idx) => initDayRound(idx, selectedRole, true)}
          phase={phase}
          onCommitPhase={handleCommitPhase}
          activeBlockIndex={activeBlockIndex}
          onSelectBlock={setActiveBlockIndex}
          epexPrices={epexPrices}
          contractType={contractType}
          onSelectContract={setContractType}
          hemsSchedule={hemsSchedule}
          onUpdateHemsBlock={handleUpdateHemsBlock}
          onAutoOptimizeHems={handleAutoOptimizeHems}
          hemsResults={hemsResults}
          fuseLimitKw={fuseLimitKw}
          batteryCapacityKwh={batteryCapacityKwh}
          brpState={brpState}
          onUpdateBrp={(patch) => setBrpState((prev) => ({ ...prev, ...patch }))}
          playerEpexBids={playerEpexBids}
          onAddEpexBid={handleAddEpexBid}
          intradayOrders={intradayOrders}
          onFillIntradayOrder={handleFillIntradayOrder}
          nodes={nodes}
          gopacsRequests={gopacsRequests}
          onSolveGopacsRequest={handleSolveGopacsRequest}
          onBoostGopacsBounty={handleBoostGopacsBounty}
          tsoState={tsoState}
          onUpdateTso={(patch) => setTsoState((prev) => ({ ...prev, ...patch }))}
          selectedRole={selectedRole}
          onSelectRole={setSelectedRole}
          onSwitchToProMode={() => {
            sound.playClick();
            setUiMode('PRO_CONTROL_ROOM');
          }}
          onOpenCentralMonitor={() => {
            sound.playClick();
            setScreenState('CENTRAL_SCREEN');
          }}
          onOpenGddModal={() => setIsGddModalOpen(true)}
          onReturnTitle={() => {
            sound.playClick();
            setScreenState('TITLE_MENU');
          }}
          isMuted={isMuted}
          onToggleMute={() => setIsMuted(sound.toggleMute())}
        />
        <GddSummaryModal
          isOpen={isGddModalOpen}
          onClose={() => setIsGddModalOpen(false)}
        />
      </>
    );
  }

  // ============================================================================
  // ROLE-LINKED PERSONAL DESK SHELL (Suited Exclusively to Assigned Player Role)
  // ============================================================================
  const phaseMeta = PHASE_METADATA[phase];
  const mins = Math.floor(phaseTimeLeft / 60);
  const secs = phaseTimeLeft % 60;
  const formattedTimer = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const curHemsBlock = hemsResults[activeBlockIndex];

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0B0F17] text-slate-100 select-none">
      {/* ==================================================================== */}
      {/* ZONE 1: TOP TELEMETRY BAR                                            */}
      {/* ==================================================================== */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0F172A] px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setScreenState('TITLE_MENU')}
            className="font-extrabold tracking-tight text-white hover:text-amber-400 transition-colors text-sm whitespace-nowrap shrink-0"
          >
            GRIDLOCK NL
          </button>
          <span className="text-slate-700">|</span>
          <button
            onClick={() => {
              sound.playClick();
              setUiMode('VISUAL_STEP_BY_STEP');
            }}
            className="rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1 text-xs font-extrabold text-emerald-300 hover:bg-emerald-500/30 transition-colors whitespace-nowrap"
          >
            ✨ Step-by-Step Visual Board
          </button>
          <div className="flex items-center gap-2 rounded-md border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs font-mono">
            <span className="font-bold text-sky-300">{phaseMeta.short}</span>
            <span className="text-slate-500">·</span>
            <span className="font-bold text-white tabular-nums">{formattedTimer}</span>
            {phase === 'PHASE_4_REALTIME' && isFastForward2x && (
              <span className="rounded bg-emerald-500 px-1.5 py-0.2 text-[10px] font-extrabold text-slate-950">
                2x SPEED
              </span>
            )}
          </div>
          <span className="hidden xl:inline text-xs text-slate-400 font-medium">
            {currentRoleDef.title} Personal Desk · Lv.{difficulty}
          </span>
        </div>

        {/* Center: Macro Dutch Grid Telemetry Readouts */}
        <div className="flex flex-wrap items-center gap-3.5 text-xs font-mono tabular-nums">
          <div className="flex items-center gap-1.5">
            <Sun className="h-3.5 w-3.5 text-amber-400" />
            <span>{scenario.forecastSunPct}%</span>
            <Wind className="h-3.5 w-3.5 text-sky-400 ml-1" />
            <span>{scenario.forecastWindPct}%</span>
          </div>

          <span className="text-slate-700">·</span>

          <div>
            <span className="text-slate-400">Grid: </span>
            <strong
              className={
                Math.abs(50 - tsoState.systemFrequencyHz) > 0.15
                  ? 'text-rose-400'
                  : 'text-emerald-400'
              }
            >
              {tsoState.systemFrequencyHz.toFixed(2)} Hz
            </strong>
          </div>

          <span className="text-slate-700">·</span>

          <div>
            <span className="text-slate-400">EPEX Avg: </span>
            <strong className="text-white">{avgEpex} €/MWh</strong>
          </div>

          <span className="text-slate-700">·</span>

          <div
            title={
              isCriticalFrequencyInstability
                ? `CRITICAL GRID INSTABILITY: |${tsoState.systemFrequencyHz.toFixed(2)} Hz - 50.00 Hz| > 0.20 Hz`
                : 'TenneT Real-Time Imbalance Settlement Price & Regulation State'
            }
            className={`flex items-center gap-1.5 rounded-md px-2 py-0.5 transition-all ${
              isCriticalFrequencyInstability
                ? 'animate-pulse border border-rose-500 bg-rose-500/20 shadow-[0_0_14px_rgba(244,63,94,0.55)] ring-1 ring-rose-500/60'
                : 'border border-transparent'
            }`}
          >
            {isCriticalFrequencyInstability && (
              <span className="inline-block h-2 w-2 rounded-full bg-rose-500 animate-ping" />
            )}
            <span
              className={
                isCriticalFrequencyInstability
                  ? 'text-rose-200 font-bold'
                  : 'text-slate-400'
              }
            >
              Imbalance:{' '}
            </span>
            <strong
              className={
                isCriticalFrequencyInstability ||
                tsoState.currentRegulationState === 2
                  ? 'text-rose-400'
                  : 'text-amber-300'
              }
            >
              {tsoState.liveImbalancePriceEurMwh >= 0
                ? `+${tsoState.liveImbalancePriceEurMwh}`
                : tsoState.liveImbalancePriceEurMwh}{' '}
              €/MWh (State {tsoState.currentRegulationState > 0 ? '+' : ''}
              {tsoState.currentRegulationState})
              {isCriticalFrequencyInstability ? ' ⚠️ Δf>0.2Hz' : ''}
            </strong>
          </div>

          <span className="text-slate-700">·</span>

          <div>
            <span className="text-slate-400">DSO East: </span>
            <strong
              className={
                eastLoadPct > 100
                  ? 'text-rose-400'
                  : eastLoadPct > 85
                  ? 'text-amber-300'
                  : 'text-emerald-400'
              }
            >
              {eastLoadPct}% {eastLoadPct > 100 ? 'CONGESTED' : 'OK'}
            </strong>
          </div>
        </div>

        {/* Right: Game Master Badge, Full-Page Central Screen Button & Utilities */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              sound.playClick();
              setIsGameMaster((gm) => !gm);
            }}
            title="Toggle Game Master Authority (Only Game Master can change player roles after game start)"
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              isGameMaster
                ? 'border-amber-400 bg-amber-500 text-slate-950'
                : 'border-slate-700 bg-slate-800/90 text-slate-300 hover:border-amber-400/50'
            }`}
          >
            {isGameMaster ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>{isGameMaster ? 'GM: ON' : 'GM: Locked'}</span>
          </button>

          <button
            onClick={() => {
              sound.playClick();
              setScreenState('CENTRAL_SCREEN');
            }}
            className="flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 px-2.5 py-1.5 text-xs font-bold text-sky-300 hover:bg-sky-500/25 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Full-Page Central Screen (M)</span>
          </button>

          <button
            onClick={() => setIsGddModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5 text-sky-400" />
            <span>Spec</span>
          </button>
          <button
            onClick={() => setIsMuted(sound.toggleMute())}
            className="rounded-lg border border-slate-700 bg-slate-800/90 p-1.5 text-slate-300 hover:text-white transition-colors"
            aria-label="Mute toggle"
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={() =>
              setScreenState(screenState === 'PAUSED' ? 'PLAYING' : 'PAUSED')
            }
            className="rounded-lg border border-slate-700 bg-slate-800/90 p-1.5 text-slate-300 hover:text-white transition-colors"
            aria-label="Pause simulation"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* MIDDLE 3-COLUMN WORKSPACE (LEFT SIDEBAR | ROLE PERSONAL DESK | FEED) */}
      {/* ==================================================================== */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT SIDEBAR: Assigned Personal Desk Info & Game Master Role Lock */}
        <aside className="w-64 xl:w-72 border-r border-slate-800 bg-[#0F172A]/60 p-3.5 flex flex-col justify-between overflow-y-auto shrink-0">
          <div className="space-y-3.5">
            {/* Active Role Card & Balance */}
            <div className="rounded-lg border border-sky-500/40 bg-[#0B0F17] p-3">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase text-sky-400">
                <span>LINKED PERSONAL DESK</span>
                <span>ROOM: {roomCode}</span>
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                {currentRoleDef.title}
              </div>
              <div className="text-xs text-slate-400">
                {currentRoleDef.dutchTitle} · {currentRoleDef.entityExample}
              </div>

              <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between font-mono">
                <span className="text-xs text-slate-400">Balance / Budget:</span>
                <span
                  className={`text-sm font-bold tabular-nums ${
                    playerCashEur >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  €{playerCashEur.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Game Master Role Assignment Lock */}
            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase font-bold text-amber-400 flex items-center gap-1">
                  {isGameMaster ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>
                    {isGameMaster ? 'Game Master Role Control' : 'Role Assignment Locked'}
                  </span>
                </span>
              </div>

              {!isGameMaster ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Only the <strong className="text-white">Game Master</strong> can change player roles after game start. Your Personal Desk is locked to{' '}
                    <strong className="text-sky-300">{currentRoleDef.title}</strong>.
                  </p>
                  <button
                    onClick={() => {
                      sound.playClick();
                      setIsGameMaster(true);
                    }}
                    className="w-full rounded border border-amber-500/40 bg-amber-500/10 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20 transition-colors"
                  >
                    Authenticate as Game Master
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-amber-200/90 leading-snug">
                    Game Master active: Reassign this player&apos;s linked Personal Desk role:
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ROLE_DEFINITIONS.map((r) => {
                      const active = r.id === selectedRole;
                      return (
                        <button
                          key={r.id}
                          onClick={() => handleGameMasterChangePlayerRole(r.id)}
                          className={`rounded border px-2 py-1.5 text-left text-xs font-semibold transition-colors truncate ${
                            active
                              ? 'border-amber-400 bg-amber-500 text-slate-950 font-bold'
                              : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-amber-400/50 hover:text-white'
                          }`}
                        >
                          {r.id.replace('_', ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Difficulty Progression Switcher (Game Master or Pre-Round) */}
            <div>
              <div className="text-[11px] font-mono uppercase text-slate-400 mb-1.5">
                Difficulty Progression Level:
              </div>
              <div className="grid grid-cols-3 gap-1">
                {([1, 2, 3] as DifficultyLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => {
                      sound.playClick();
                      setDifficulty(lvl);
                    }}
                    className={`rounded border py-1.5 text-center text-xs font-mono font-bold transition-colors ${
                      difficulty === lvl
                        ? 'border-emerald-400 bg-emerald-500/20 text-white'
                        : 'border-slate-800 bg-[#0B0F17] text-slate-400 hover:text-white'
                    }`}
                  >
                    Lv.{lvl} {lvl === 1 ? 'Easy' : lvl === 2 ? 'Prac' : 'Exp'}
                  </button>
                ))}
              </div>
            </div>

            {/* Normalized 0-100 Role KPI Win Condition */}
            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3 space-y-1.5">
              <div className="text-[11px] font-mono uppercase text-amber-400 flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5" />
                <span>Your Role KPI (0–100 pts)</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {currentRoleDef.winCondition}
              </p>
            </div>

            {/* Scenario Day Selector */}
            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3 space-y-2">
              <div className="text-[11px] font-mono uppercase text-slate-400">
                Scenario Campaign Day
              </div>
              <div className="grid grid-cols-4 gap-1">
                {WEATHER_SCENARIOS.map((s, idx) => (
                  <button
                    key={s.dayNumber}
                    onClick={() => {
                      sound.playPhaseAdvance();
                      initDayRound(idx, selectedRole, true);
                    }}
                    className={`rounded py-1 text-xs font-mono font-bold transition-colors ${
                      dayIndex === idx
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-900 text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    D{s.dayNumber}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-slate-400 leading-snug">
                {scenario.description}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 text-[11px] font-mono text-slate-500">
            Keys: 1–8 Blocks · M Central Screen · Space Commit
          </div>
        </aside>

        {/* CENTER WORKSPACE: Dedicated Personal Desk Suited Strictly to the Player's Role */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#0B0F17]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0F172A]/40 px-4 py-2.5 shrink-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-sky-500/20 border border-sky-400/50 px-2.5 py-1 text-xs font-bold text-sky-300">
                <Layers className="h-3.5 w-3.5" />
                <span>
                  {currentRoleDef.title} Personal Desk ({currentRoleDef.primaryUiParadigm})
                </span>
              </span>
              <span className="text-xs text-slate-300 hidden md:inline">
                <strong className="text-amber-300">{phaseMeta.title}:</strong>{' '}
                <span className="text-slate-400">{phaseMeta.hint}</span>
              </span>
            </div>

            <button
              onClick={() => {
                sound.playClick();
                setScreenState('CENTRAL_SCREEN');
              }}
              className="flex items-center gap-1 text-xs font-bold text-amber-400 hover:text-amber-300"
            >
              <span>Switch to Full-Page Central Market Screen (M)</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Role-Tailored Personal Telemetry Header (Each role has its own dedicated desk header) */}
            {selectedRole === 'END_USER' && (
              <div className="rounded-lg border border-sky-500/30 bg-[#0F172A] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5 mb-3">
                  <div>
                    <span className="text-[11px] font-mono uppercase text-sky-400">
                      END USER PERSONAL DESK · SMART HOME HEMS &amp; 3×25A METER CABINET
                    </span>
                    <h3 className="text-sm font-bold text-white">
                      Block [{TIME_BLOCKS[activeBlockIndex].label}] · Retail Contract:{' '}
                      <span className="text-amber-300 font-mono">{contractType}</span> · EPEX Price:{' '}
                      <span className="text-emerald-400 font-mono">
                        €{epexPrices[activeBlockIndex]}/MWh
                      </span>
                    </h3>
                  </div>
                  <div className="text-right font-mono text-xs">
                    <span className="text-slate-400">Cluster Impact (×2,500 Homes): </span>
                    <strong className="text-amber-300">
                      {curHemsBlock?.macroClusterMw >= 0
                        ? `+${curHemsBlock?.macroClusterMw}`
                        : curHemsBlock?.macroClusterMw}{' '}
                      MW on DSO Node East
                    </strong>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono text-xs">
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">NET HOUSEHOLD FLOW</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {curHemsBlock?.netGridKw >= 0
                        ? `+${curHemsBlock?.netGridKw} kW (Import)`
                        : `${curHemsBlock?.netGridKw} kW (Export)`}
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">MAIN FUSE ({fuseLimitKw} kW)</div>
                    <div
                      className={`text-sm font-bold mt-0.5 ${
                        curHemsBlock?.fuseStatus === 'OVERLOAD'
                          ? 'text-rose-400'
                          : curHemsBlock?.fuseStatus === 'WARNING'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {curHemsBlock?.absLoadKw.toFixed(2)} kW ({curHemsBlock?.fuseStatus})
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">HOME BATTERY ({batteryCapacityKwh} kWh)</div>
                    <div className="text-sm font-bold text-sky-300 mt-0.5">
                      {curHemsBlock?.batterySocPct}% SoC
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">EV BATTERY (60 kWh)</div>
                    <div className="text-sm font-bold text-emerald-400 mt-0.5">
                      {curHemsBlock?.evSocPct}% SoC
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">INDOOR COMFORT TEMP</div>
                    <div className="text-sm font-bold text-amber-300 mt-0.5">
                      {curHemsBlock?.indoorTempC.toFixed(1)}°C
                    </div>
                  </div>
                </div>
              </div>
            )}

            {selectedRole === 'SUPPLIER' && (
              <div className="rounded-lg border border-amber-500/30 bg-[#0F172A] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5 mb-3">
                  <div>
                    <span className="text-[11px] font-mono uppercase text-amber-400">
                      ENERGY SUPPLIER PERSONAL DESK · RETAIL TARIFF &amp; WHOLESALE HEDGING TERMINAL
                    </span>
                    <h3 className="text-sm font-bold text-white">
                      Active Retail Portfolio: {supplierState.activeHouseholds.toLocaleString()} Dutch Households ({supplierState.marketSharePct.toFixed(1)}% Share)
                    </h3>
                  </div>
                  <div className="font-mono text-xs text-slate-300">
                    Block [{TIME_BLOCKS[activeBlockIndex].shortLabel}] Wholesale EPEX:{' '}
                    <strong className="text-amber-300">€{epexPrices[activeBlockIndex]}/MWh</strong>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs">
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">FIXED RETAIL TARIFF</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      €{supplierState.fixedRateEurKwh.toFixed(2)} / kWh
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">TERUGLEVERKOSTEN (SOLAR FEE)</div>
                    <div className="text-sm font-bold text-amber-300 mt-0.5">
                      €{supplierState.terugleverKostenEurKwh.toFixed(2)} / kWh
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">OTC BILATERAL PPA HEDGE</div>
                    <div className="text-sm font-bold text-sky-300 mt-0.5">
                      {supplierState.otcHedgedMwPerBlock} MW / Block
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">BLOCK EPEX PROCUREMENT</div>
                    <div className="text-sm font-bold text-emerald-400 mt-0.5">
                      {supplierState.epexPurchasedMw[activeBlockIndex]} MW Bought
                    </div>
                  </div>
                </div>
              </div>
            )}

            {selectedRole === 'CSP' && (
              <div className="rounded-lg border border-emerald-500/30 bg-[#0F172A] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5 mb-3">
                  <div>
                    <span className="text-[11px] font-mono uppercase text-emerald-400">
                      CSP PERSONAL DESK · VIRTUAL POWER PLANT (VPP) &amp; GOPACS IDCONS AGGREGATOR
                    </span>
                    <h3 className="text-sm font-bold text-white">
                      Location-Linked Paired Order Desk (ΔP_Congested + ΔP_SafeNode = 0.0 MW)
                    </h3>
                  </div>
                  <div className="font-mono text-xs text-emerald-400 font-bold">
                    Solved Pairs: {cspSolvedCount} · Earned Spread: +€{cspGopacsProfitEur.toLocaleString()}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs">
                  {cspFleet.map((pool) => (
                    <div
                      key={pool.nodeId}
                      className="rounded border border-slate-800 bg-[#0B0F17] p-2.5"
                    >
                      <div className="text-[10px] text-slate-400 truncate">{pool.nodeName}</div>
                      <div className="text-xs font-bold text-white mt-0.5">
                        +{pool.availableChargeMw} / -{pool.availableDischargeMw} MW
                      </div>
                      <div className="text-[10px] text-sky-400">Fleet SoC: {pool.socPct}%</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedRole === 'BRP' && (
              <div className="rounded-lg border border-sky-500/30 bg-[#0F172A] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5 mb-3">
                  <div>
                    <span className="text-[11px] font-mono uppercase text-sky-400">
                      BRP PERSONAL DESK · WHOLESALE GENERATION, E-PROGRAM &amp; INTRADAY TRADING DESK
                    </span>
                    <h3 className="text-sm font-bold text-white">
                      Block [{TIME_BLOCKS[activeBlockIndex].label}] E-Program Position:{' '}
                      <span className="font-mono text-amber-300">
                        {brpState.eProgramMw[activeBlockIndex]} MW
                      </span>
                    </h3>
                  </div>
                  <div className="font-mono text-xs">
                    Passive Balancing PnL:{' '}
                    <strong
                      className={
                        brpPassiveProfitEur >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }
                    >
                      {brpPassiveProfitEur >= 0 ? '+' : ''}€{brpPassiveProfitEur.toLocaleString()}
                    </strong>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs">
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">OFFSHORE WIND FLEET</div>
                    <div className="text-sm font-bold text-sky-300 mt-0.5">
                      {Math.round(
                        brpState.offshoreWindCapacityMw *
                          scenario.windProfile[activeBlockIndex]
                      )}{' '}
                      / {brpState.offshoreWindCapacityMw} MW
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">SOLAR PARK FLEET</div>
                    <div className="text-sm font-bold text-amber-300 mt-0.5">
                      {Math.round(
                        brpState.solarParkCapacityMw *
                          scenario.solarProfile[activeBlockIndex]
                      )}{' '}
                      / {brpState.solarParkCapacityMw} MW
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">GAS CCGT DISPATCHABLE</div>
                    <div className="text-sm font-bold text-orange-400 mt-0.5">
                      {brpState.gasCcgtCapacityMw} MW Cap
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#0B0F17] p-2.5">
                    <div className="text-[10px] text-slate-400">INTRADAY NET HEDGED</div>
                    <div className="text-sm font-bold text-emerald-400 mt-0.5">
                      {brpState.intradayNetMw[activeBlockIndex] >= 0
                        ? `+${brpState.intradayNetMw[activeBlockIndex]}`
                        : brpState.intradayNetMw[activeBlockIndex]}{' '}
                      MW
                    </div>
                  </div>
                </div>
              </div>
            )}

            {(selectedRole === 'DSO' || selectedRole === 'TSO') && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-5 h-56">
                  <GridMapCanvas
                    nodes={nodes}
                    activeBlockIndex={activeBlockIndex}
                    selectedNodeId={selectedNodeId}
                    onSelectNode={(nid) => {
                      sound.playClick();
                      setSelectedNodeId(nid);
                    }}
                    frequencyHz={tsoState.systemFrequencyHz}
                    regulationState={tsoState.currentRegulationState}
                    imbalancePriceEurMwh={tsoState.liveImbalancePriceEurMwh}
                    isRealtimePhase={phase === 'PHASE_4_REALTIME'}
                    shakeTrigger={shakeTrigger}
                    compact={true}
                  />
                </div>
                <div className="xl:col-span-7 rounded-lg border border-slate-800 bg-[#0F172A] p-4 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-mono uppercase text-sky-400">
                      {selectedRole === 'DSO'
                        ? 'DSO PERSONAL DESK · REGIONAL SUBSTATION & NETCONGESTIE SCADA'
                        : 'TSO PERSONAL DESK · TENNET 380kV NATIONAL FREQUENCY & RESERVE CONTROL'}
                    </div>
                    <h3 className="text-sm font-bold text-white mt-0.5">
                      Block [{TIME_BLOCKS[activeBlockIndex].label}] · National Frequency:{' '}
                      <span className="font-mono text-emerald-400">
                        {tsoState.systemFrequencyHz.toFixed(3)} Hz
                      </span>{' '}
                      · Regeltoestand:{' '}
                      <span className="font-mono text-amber-300">
                        State {tsoState.currentRegulationState > 0 ? '+' : ''}
                        {tsoState.currentRegulationState}
                      </span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs mt-3">
                      {nodes.map((n) => {
                        const flow = n.actualFlowMw[activeBlockIndex] ?? 0;
                        const loadPct = Math.round(
                          (Math.abs(flow) / n.thermalLimitMw) * 100
                        );
                        return (
                          <div
                            key={n.id}
                            onClick={() => setSelectedNodeId(n.id)}
                            className={`cursor-pointer rounded border p-2 transition-colors ${
                              selectedNodeId === n.id
                                ? 'border-sky-400 bg-sky-500/10'
                                : 'border-slate-800 bg-[#0B0F17]'
                            }`}
                          >
                            <div className="text-[10px] text-slate-400 truncate">
                              {n.name.replace('Node ', 'N')}
                            </div>
                            <div className="text-xs font-bold text-white mt-0.5">
                              {flow >= 0 ? `+${flow}` : flow} MW
                            </div>
                            <div
                              className={`text-[10px] font-bold ${
                                loadPct > 100
                                  ? 'text-rose-400'
                                  : loadPct > 85
                                  ? 'text-amber-300'
                                  : 'text-emerald-400'
                              }`}
                            >
                              {loadPct}% Load
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-xs font-mono text-slate-400">
                    <span>
                      System Imbalance ΔP_sys:{' '}
                      <strong className="text-white">
                        {tsoState.liveSystemImbalanceMw} MW
                      </strong>
                    </span>
                    <span>
                      Open GOPACS Alerts:{' '}
                      <strong className="text-rose-400">
                        {
                          gopacsRequests.filter(
                            (r) => !r.solvedByPlayer && !r.solvedByCpu
                          ).length
                        }
                      </strong>
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Dedicated Interactive Role Workspace for the User's Linked Role Only */}
            <RoleWorkspaces
              role={selectedRole}
              difficulty={difficulty}
              phase={phase}
              scenario={scenario}
              activeBlockIndex={activeBlockIndex}
              onSelectBlock={(i) => {
                sound.playClick();
                setActiveBlockIndex(i);
              }}
              epexPrices={epexPrices}
              contractType={contractType}
              onSelectContract={(c) => {
                sound.playClick();
                setContractType(c);
              }}
              hemsSchedule={hemsSchedule}
              onUpdateHemsBlock={handleUpdateHemsBlock}
              onAutoOptimizeHems={handleAutoOptimizeHems}
              hemsResults={hemsResults}
              fuseLimitKw={fuseLimitKw}
              batteryCapacityKwh={batteryCapacityKwh}
              smartLoadBalancer={smartLoadBalancer}
              onToggleSmartLoadBalancer={() => {
                sound.playClick();
                setSmartLoadBalancer((s) => !s);
              }}
              dsoFlexAlertActive={dsoFlexAlertActive}
              acceptedDsoFlexBonus={acceptedDsoFlexBonus}
              onAcceptDsoFlexBonus={handleAcceptDsoFlexBonus}
              supplierState={supplierState}
              onUpdateSupplier={(patch) => {
                sound.playClick();
                setSupplierState((prev) => ({ ...prev, ...patch }));
              }}
              cspFleet={cspFleet}
              gopacsRequests={gopacsRequests}
              onSolveGopacsRequest={handleSolveGopacsRequest}
              brpState={brpState}
              onUpdateBrp={(patch) =>
                setBrpState((prev) => ({ ...prev, ...patch }))
              }
              playerEpexBids={playerEpexBids}
              onAddEpexBid={handleAddEpexBid}
              intradayOrders={intradayOrders}
              onFillIntradayOrder={handleFillIntradayOrder}
              nodes={nodes}
              selectedNodeId={selectedNodeId}
              onSelectNode={(nid) => {
                sound.playClick();
                setSelectedNodeId(nid);
              }}
              onBoostGopacsBounty={handleBoostGopacsBounty}
              onIssueCbcContract={handleIssueCbcContract}
              onUpgradeTransformer={handleUpgradeTransformer}
              tsoState={tsoState}
              onUpdateTso={(patch) => {
                sound.playClick();
                setTsoState((prev) => ({ ...prev, ...patch }));
              }}
            />
          </div>
        </main>

        {/* RIGHT PANEL: Live Cause & Effect Ticker + Autonomous CPU Feed */}
        <aside className="hidden lg:flex w-72 xl:w-80 border-l border-slate-800 bg-[#0F172A]/60 p-3.5 flex-col justify-between overflow-hidden shrink-0">
          <div className="flex flex-col flex-1 min-h-0">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Cpu className="h-4 w-4 text-sky-400" />
                <span>Live Cause &amp; Effect Feed</span>
              </div>
              <span className="text-[10px] font-mono text-emerald-400">
                14 Seats Active
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 py-2.5 pr-1">
              {causeEffectTicker.slice(0, 5).map((ce) => (
                <div
                  key={ce.id}
                  className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-sky-300 mb-1">
                    <span className="font-bold">🕒 {ce.time} · {ce.actor}</span>
                    <span className="text-amber-300 font-bold">{ce.nodeImpactText}</span>
                  </div>
                  <p className="text-[11px] text-slate-200 leading-snug">{ce.actionText}</p>
                </div>
              ))}

              {marketFeed.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    item.severity === 'CRITICAL'
                      ? 'border-rose-500/50 bg-rose-500/10'
                      : item.severity === 'WARNING'
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : item.severity === 'SUCCESS'
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-slate-800 bg-[#0B0F17]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 mb-1">
                    <span className="font-bold text-slate-200">{item.actor}</span>
                    <span>{item.timestamp}</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">{item.message}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 rounded-lg border border-slate-800 bg-[#0B0F17] p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 mb-1">
              <Activity className="h-3.5 w-3.5" />
              <span>Tactical Role Coach (Lv.{difficulty})</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              {selectedRole === 'END_USER' &&
                'Your actions scale by M_scale = 2,500 homes! Shifting your 11 kW EV out of 18:00 relieves 27.5 MW on DSO Node East.'}
              {selectedRole === 'SUPPLIER' &&
                'Balance Fixed Tariffs and Terugleverkosten against wholesale EPEX clearing prices.'}
              {selectedRole === 'CSP' &&
                'Ensure Leg B counter-node stays ≤100% thermal load when pairing GOPACS congestion orders.'}
              {selectedRole === 'BRP' &&
                'Fix weather forecast errors in the Intraday book before Phase 4 delivery starts.'}
              {selectedRole === 'DSO' &&
                'Any regional cable left >110% in Phase 4 trips offline (-40 KPI pts). Post GOPACS bounties early!'}
              {selectedRole === 'TSO' &&
                'National frequency follows f_t = 50.00 + (ΔP_sys / 1,000). Keep it within 49.90–50.10 Hz!'}
            </p>
          </div>
        </aside>
      </div>

      {/* ==================================================================== */}
      {/* ZONE 4: BOTTOM TIMELINE SCRUBBER + PHASE 4 2x FAST-FORWARD + COMMIT  */}
      {/* ==================================================================== */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0F172A] px-4 py-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          <span className="text-[11px] font-mono uppercase text-slate-400 mr-1 hidden sm:inline">
            {difficulty === 1 ? '4 Starter Blocks:' : '8 Time Blocks:'}
          </span>
          {(difficulty === 1 ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6, 7]).map((i) => {
            const b = TIME_BLOCKS[i];
            const isSelected = activeBlockIndex === i;
            const epex = epexPrices[i];
            return (
              <button
                key={b.index}
                onClick={() => {
                  sound.playClick(500 + i * 35);
                  setActiveBlockIndex(i);
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono transition-all whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'border-sky-400 bg-sky-500/20 text-white font-bold'
                    : 'border-slate-800 bg-[#0B0F17] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span>[{difficulty === 1 ? b.easyGroupLabel : b.shortLabel}</span>
                {b.isSolarPeak ? ' ☀️' : b.isEveningPeak ? ' 🔥' : ''}
                <span>] </span>
                <span
                  className={
                    epex < 0
                      ? 'text-emerald-400'
                      : epex > 140
                      ? 'text-rose-400'
                      : 'text-amber-300'
                  }
                >
                  €{epex}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {phase === 'PHASE_4_REALTIME' && (
            <button
              onClick={() => {
                if (!isFrequencyStableForFastForward) return;
                sound.playClick(780);
                setIsFastForward2x((f) => !f);
              }}
              disabled={!isFrequencyStableForFastForward}
              title={
                isFrequencyStableForFastForward
                  ? 'Double the Phase 4 real-time tick speed (2x) while grid frequency is stable'
                  : 'Fast-Forward disabled: Grid frequency is unstable (|f - 50Hz| > 0.15Hz)'
              }
              className={`flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-extrabold transition-all whitespace-nowrap shrink-0 ${
                !isFrequencyStableForFastForward
                  ? 'border-rose-500/40 bg-rose-950/40 text-rose-300 opacity-60 cursor-not-allowed'
                  : isFastForward2x
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950 shadow-lg'
                  : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              <FastForward className="h-4 w-4" />
              <span>
                {!isFrequencyStableForFastForward
                  ? '2x Locked (Freq Unstable)'
                  : isFastForward2x
                  ? 'Fast-Forward 2x: ON'
                  : 'Fast-Forward (2x Speed)'}
              </span>
            </button>
          )}

          <button
            onClick={handleCommitPhase}
            className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 transition-colors shadow whitespace-nowrap shrink-0"
          >
            <FastForward className="h-4 w-4 fill-current" />
            <span>
              {phase === 'PHASE_2_DAY_AHEAD' && difficulty === 1
                ? 'Commit & Skip to Live 50Hz (Space)'
                : phase === 'PHASE_4_REALTIME'
                ? 'Settle Day & View Receipt (Space)'
                : 'Ready / Commit Phase >> (Space)'}
            </span>
          </button>
        </div>
      </footer>

      {/* ==================================================================== */}
      {/* PAUSE MODAL                                                          */}
      {/* ==================================================================== */}
      {screenState === 'PAUSED' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0F172A] p-6 text-center space-y-4 shadow-2xl">
            <h2 className="text-xl font-bold text-white">Simulation Paused</h2>
            <p className="text-xs text-slate-400">
              {scenario.title} · {phaseMeta.title} · Active Role: {currentRoleDef.title}
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={() => setScreenState('PLAYING')}
                className="w-full rounded-lg bg-amber-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                Resume Simulation (Esc)
              </button>
              <button
                onClick={() => {
                  initDayRound(dayIndex, selectedRole, false);
                  setScreenState('PLAYING');
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors"
              >
                Restart Current Day
              </button>
              <button
                onClick={() => setScreenState('TITLE_MENU')}
                className="w-full rounded-lg border border-slate-800 bg-[#0B0F17] py-2.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
              >
                Return to Title Screen &amp; Lobby Setup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* PHASE 5: END-OF-ROUND FINANCIAL & PHYSICAL SETTLEMENT RECEIPT MODAL  */}
      {/* ==================================================================== */}
      {screenState === 'ROUND_SUMMARY' && roundSettlement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0F172A] text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div>
                <div className="text-xs font-mono uppercase text-amber-400">
                  PHASE 5 · END-OF-DAY FINANCIAL &amp; NORMALIZED KPI RECEIPT
                </div>
                <h2 className="text-lg font-bold text-white">
                  {scenario.title} — {currentRoleDef.title} ({currentRoleDef.dutchTitle})
                </h2>
                <div className="text-xs font-mono text-sky-400 mt-0.5">
                  {roundSettlement.kpiFormulaExplanation}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right font-mono">
                  <div className="text-xs text-slate-400">Normalized Role KPI</div>
                  <div className="flex items-center justify-end gap-2">
                    <div
                      className={`text-xl font-extrabold ${
                        roundSettlement.kpiPassed ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {roundSettlement.kpiScore} / 100 pts
                    </div>

                    {/* Small Bell Icon with Notification Badge next to KPI Score */}
                    <button
                      onClick={handleShowKpiToast}
                      title="Compare current round KPI against 5-day rolling average"
                      aria-label="Compare current round KPI against 5-day rolling average"
                      className="relative inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-800/90 p-2 text-amber-300 hover:border-amber-400 hover:bg-slate-800 hover:text-amber-200 transition-all"
                    >
                      <Bell className="h-4 w-4" />
                      <span
                        className={`absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-mono font-extrabold leading-none shadow ${
                          hasUnreadKpiAlert
                            ? 'bg-rose-500 text-white animate-bounce'
                            : 'bg-sky-500 text-slate-950'
                        }`}
                      >
                        {roundSettlement.kpiScore - rolling5DayAvgKpi >= 0
                          ? `+${roundSettlement.kpiScore - rolling5DayAvgKpi}`
                          : roundSettlement.kpiScore - rolling5DayAvgKpi}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Toast Message Comparing Current Round KPI vs. 5-Day Rolling Average */}
            {roundSummaryToast && (
              <div
                role="status"
                aria-live="polite"
                className={`mx-6 mt-4 flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-xs shadow-lg transition-all ${
                  roundSummaryToast.deltaKpi >= 0
                    ? 'border-emerald-500/60 bg-emerald-950/90 text-emerald-100'
                    : 'border-amber-500/60 bg-amber-950/90 text-amber-100'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <Bell className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                  <div>
                    <div className="font-mono font-bold text-white">
                      {roundSummaryToast.title}
                    </div>
                    <p className="text-slate-200 mt-0.5 leading-relaxed">
                      {roundSummaryToast.message}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setRoundSummaryToast(null)}
                  aria-label="Dismiss toast"
                  className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Financial Breakdown */}
                <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4 space-y-2.5 font-mono text-xs">
                  <div className="font-sans text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    1. Daily Cashflow Breakdown
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Gross Market / Export Revenue:</span>
                    <span className="text-emerald-400">+€{roundSettlement.grossRevenueEur.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Import / Generation / Reserve Costs:</span>
                    <span className="text-rose-400">-€{roundSettlement.grossCostsEur.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Energiebelasting / Imbalance Penalties:</span>
                    <span className="text-rose-400">-€{roundSettlement.taxesAndPenaltiesEur.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">GOPACS / CSP Flexibility Bonus Earned:</span>
                    <span className="text-amber-300">+€{roundSettlement.flexAndGopacsBonusEur.toLocaleString()}</span>
                  </div>
                  <div className="border-t border-slate-800 pt-2.5 flex justify-between text-sm font-bold">
                    <span className="font-sans text-white">Net Daily Cashflow:</span>
                    <span
                      className={
                        roundSettlement.netCashflowEur >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }
                    >
                      {roundSettlement.netCashflowEur >= 0 ? '+' : ''}€
                      {roundSettlement.netCashflowEur.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Comfort & Physical Grid KPIs */}
                <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    2. Role Physical &amp; Comfort KPIs
                  </div>
                  {roundSettlement.kpiBreakdown.map((k, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded border border-slate-800/90 bg-slate-900/50 px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">{k.label}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Target: {k.targetText}
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="font-bold text-white">{k.valueText}</div>
                        <div
                          className={`text-[10px] font-bold flex items-center justify-end gap-1 ${
                            k.status === 'PASS'
                              ? 'text-emerald-400'
                              : k.status === 'WARN'
                              ? 'text-amber-300'
                              : 'text-rose-400'
                          }`}
                        >
                          {k.status === 'PASS' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <AlertCircle className="h-3 w-3" />
                          )}
                          <span>{k.status}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Battery Degradation Mechanic & State-of-Health Monitor */}
              <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                      <BatteryWarning className="h-4 w-4 text-amber-400" />
                      <span>Battery Degradation &amp; Cycle Wear Telemetry</span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Degradation Rate increases by <strong className="font-mono text-amber-300">+0.1% per full cycle</strong> ({roundSettlement.batteryCyclesThisRound} cycle{roundSettlement.batteryCyclesThisRound === 1 ? '' : 's'} completed today · {cumulativeBatteryCycles} total unmaintained cycles). Unmaintained wear penalizes future round KPI scores.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                    <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-right">
                      <div className="text-[10px] uppercase text-slate-400">Degradation Rate</div>
                      <div
                        className={`text-base font-extrabold ${
                          batteryDegradationPct === 0
                            ? 'text-emerald-400'
                            : batteryDegradationPct >= 0.4
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }`}
                      >
                        {batteryDegradationPct.toFixed(1)}%
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-right">
                      <div className="text-[10px] uppercase text-slate-400">KPI Score Impact</div>
                      <div
                        className={`text-base font-extrabold ${
                          roundSettlement.degradationKpiImpact === 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {roundSettlement.degradationKpiImpact === 0
                          ? '0 pts (Optimal)'
                          : `${roundSettlement.degradationKpiImpact} pts`}
                      </div>
                    </div>

                    <button
                      onClick={handlePurchaseBatteryMaintenance}
                      disabled={batteryDegradationPct === 0}
                      className={`flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 font-sans text-xs font-bold transition-all ${
                        batteryDegradationPct === 0
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 cursor-default'
                          : 'border-amber-400 bg-amber-500 text-slate-950 hover:bg-amber-400 shadow'
                      }`}
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      <span>
                        {batteryDegradationPct === 0
                          ? 'Maintenance Up-to-Date (0.0%)'
                          : `Battery Maintenance (-€${selectedRole === 'END_USER' ? '15' : '1,500'} · Reset to 0.0%)`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 5-Day Historical Performance Trend (Recharts) */}
              <HistoricalPerformanceChart
                history={roleHistory5Days}
                role={selectedRole}
              />

              {/* Upgrades Shop */}
              <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    3. Capital Upgrades &amp; Grid Investments for Next Day
                  </div>
                  <span className="font-mono text-xs text-slate-300">
                    Available Capital: <strong>€{playerCashEur.toLocaleString()}</strong>
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <button
                    onClick={() => {
                      sound.playAuctionClear();
                      setBatteryCapacityKwh((b) => b + 10);
                    }}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-left hover:border-sky-400 transition-colors"
                  >
                    <div className="font-bold text-white">Expand Home Battery (+10 kWh)</div>
                    <div className="text-slate-400 text-[11px] mt-1">
                      Current: {batteryCapacityKwh} kWh · Store more negative-price solar &amp; wind.
                    </div>
                  </button>
                  <button
                    onClick={handlePurchaseBatteryMaintenance}
                    disabled={batteryDegradationPct === 0}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      batteryDegradationPct === 0
                        ? 'border-emerald-500/30 bg-emerald-950/20 opacity-75 cursor-default'
                        : 'border-slate-800 bg-slate-900/70 hover:border-amber-400'
                    }`}
                  >
                    <div className="font-bold text-white flex items-center justify-between">
                      <span>Battery Maintenance</span>
                      <span className="font-mono text-[10px] text-amber-300">
                        -€{selectedRole === 'END_USER' ? '15' : '1,500'}
                      </span>
                    </div>
                    <div className="text-slate-400 text-[11px] mt-1">
                      {batteryDegradationPct === 0
                        ? 'Degradation Rate at 0.0% (100% SoH · 0 KPI penalty).'
                        : `Reset ${batteryDegradationPct.toFixed(1)}% Degradation Rate to 0.0% & boost future KPI scores.`}
                    </div>
                  </button>
                  <button
                    onClick={() => {
                      sound.playAuctionClear();
                      setFuseLimitKw(24.15);
                      setSmartLoadBalancer(true);
                    }}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-left hover:border-emerald-400 transition-colors"
                  >
                    <div className="font-bold text-white">
                      Upgrade Main Fuse to 3×35A (24.15 kW)
                    </div>
                    <div className="text-slate-400 text-[11px] mt-1">
                      Current: {fuseLimitKw} kW · Allows simultaneous EV 11kW + Battery + Heat Pump.
                    </div>
                  </button>
                  <button
                    onClick={() => handleUpgradeTransformer('NODE_EAST')}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-left hover:border-amber-400 transition-colors"
                  >
                    <div className="font-bold text-white">
                      Reinforce Gelderland Substation (+75 MW)
                    </div>
                    <div className="text-slate-400 text-[11px] mt-1">
                      Reduces regional netcongestie and clears 12 queued connections.
                    </div>
                  </button>
                </div>
              </div>

              {/* 14-Seat Hybrid Leaderboard */}
              <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  4. Central Market Role Leaderboard (Normalized 0–100 KPI Score)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-xs font-mono">
                  {roundSettlement.leaderboard.map((row, idx) => (
                    <div
                      key={`${row.seatId || row.role}-${idx}`}
                      className={`rounded border px-3 py-2 flex items-center justify-between ${
                        row.isPlayer
                          ? 'border-sky-400 bg-sky-500/15 text-white'
                          : 'border-slate-800 bg-slate-900/40 text-slate-300'
                      }`}
                    >
                      <div className="truncate pr-2">
                        <span className="text-amber-400 font-bold">#{idx + 1}</span>{' '}
                        <span className="font-sans font-semibold">{row.name}</span>
                      </div>
                      <span className="font-bold text-emerald-400 shrink-0">
                        {row.kpiScore} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-800 bg-[#0B0F17] px-6 py-4">
              <button
                onClick={() => {
                  sound.playClick();
                  initDayRound(dayIndex, selectedRole, false);
                  setScreenState('PLAYING');
                }}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Replay Day {scenario.dayNumber}</span>
              </button>

              <button
                onClick={handleCommitPhase}
                className="flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 transition-colors shadow-lg"
              >
                <span>
                  Advance to Day {((dayIndex + 1) % WEATHER_SCENARIOS.length) + 1}:{' '}
                  {WEATHER_SCENARIOS[(dayIndex + 1) % WEATHER_SCENARIOS.length].title.split(': ')[1]} →
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      <GddSummaryModal
        isOpen={isGddModalOpen}
        onClose={() => setIsGddModalOpen(false)}
      />
    </div>
  );
}
