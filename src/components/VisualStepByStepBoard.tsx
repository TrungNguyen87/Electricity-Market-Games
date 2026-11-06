import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  Zap,
  Home,
  Shield,
  Sliders,
  ArrowRight,
  HelpCircle,
  Eye,
  Volume2,
  VolumeX,
  BookOpen,
  Globe,
} from 'lucide-react';
import {
  BrpPortfolioState,
  DifficultyLevel,
  EpexBid,
  GamePhase,
  GridNodeId,
  GopacsRequest,
  HemsBlockSchedule,
  HemsSimulatedBlockResult,
  IntradayOrder,
  PlayerRole,
  RegionalNodeState,
  RetailContractType,
  TsoReserveState,
  WeatherScenario,
} from '../types/game';
import { householdKwToClusterMw } from '../engine/marketEngine';
import { sound } from '../utils/sound';

export type LearningLevel = 1 | 2 | 3 | 4;

export type VisualSlotIndex = 0 | 1 | 2 | 3; // 0: Night, 1: Morning, 2: Afternoon, 3: Evening

interface VisualSlotMeta {
  slotIndex: VisualSlotIndex;
  blockIndices: [number, number];
  primaryBlockIndex: number;
  icon: string;
  name: string;
  timeRange: string;
  skyGradient: string;
  sunHeightPct: number;
}

export const VISUAL_SLOTS: VisualSlotMeta[] = [
  {
    slotIndex: 0,
    blockIndices: [0, 1],
    primaryBlockIndex: 1,
    icon: '🌙',
    name: 'Night',
    timeRange: '00:00–06:00',
    skyGradient: 'from-indigo-950 via-slate-900 to-slate-950',
    sunHeightPct: 80,
  },
  {
    slotIndex: 1,
    blockIndices: [2, 3],
    primaryBlockIndex: 2,
    icon: '🌅',
    name: 'Morning',
    timeRange: '06:00–12:00',
    skyGradient: 'from-amber-900/60 via-sky-900/70 to-slate-900',
    sunHeightPct: 45,
  },
  {
    slotIndex: 2,
    blockIndices: [4, 5],
    primaryBlockIndex: 4,
    icon: '☀️',
    name: 'Afternoon',
    timeRange: '12:00–18:00',
    skyGradient: 'from-sky-500/40 via-cyan-700/40 to-slate-900',
    sunHeightPct: 15,
  },
  {
    slotIndex: 3,
    blockIndices: [6, 7],
    primaryBlockIndex: 6,
    icon: '🌆',
    name: 'Evening',
    timeRange: '18:00–24:00',
    skyGradient: 'from-rose-900/60 via-purple-950/70 to-slate-950',
    sunHeightPct: 65,
  },
];

export interface BrickItem {
  id: string;
  type: 'SOLAR' | 'WIND' | 'GAS' | 'BATTERY_INTRA';
  label: string;
  costEurMwh: number;
  costEurKwh: number;
  colorClass: string;
  borderClass: string;
  icon: string;
}

interface FloatingCoinPopup {
  id: string;
  text: string;
  positive: boolean;
  zone: 'HOUSEHOLD' | 'PRODUCER' | 'SEESAW' | 'PIPE';
}

interface VisualStepByStepBoardProps {
  learningLevel: LearningLevel;
  onSelectLearningLevel: (lvl: LearningLevel) => void;
  difficulty: DifficultyLevel;
  onChangeDifficulty: (lvl: DifficultyLevel) => void;
  scenario: WeatherScenario;
  dayIndex: number;
  onSelectDay: (idx: number) => void;
  phase: GamePhase;
  onCommitPhase: () => void;
  activeBlockIndex: number;
  onSelectBlock: (idx: number) => void;
  epexPrices: number[];
  contractType: RetailContractType;
  onSelectContract: (c: RetailContractType) => void;
  hemsSchedule: HemsBlockSchedule[];
  onUpdateHemsBlock: (blockIndex: number, patch: Partial<HemsBlockSchedule>) => void;
  onAutoOptimizeHems: () => void;
  hemsResults: HemsSimulatedBlockResult[];
  fuseLimitKw: number;
  batteryCapacityKwh: number;
  brpState: BrpPortfolioState;
  onUpdateBrp: (patch: Partial<BrpPortfolioState>) => void;
  playerEpexBids: EpexBid[];
  onAddEpexBid: (bid: Omit<EpexBid, 'id'>) => void;
  intradayOrders: IntradayOrder[];
  onFillIntradayOrder: (orderId: string) => void;
  nodes: RegionalNodeState[];
  gopacsRequests: GopacsRequest[];
  onSolveGopacsRequest: (reqId: string, counterNodeId: GridNodeId) => void;
  onBoostGopacsBounty: (reqId: string, extraEur: number) => void;
  tsoState: TsoReserveState;
  onUpdateTso: (patch: Partial<TsoReserveState>) => void;
  selectedRole: PlayerRole;
  onSelectRole: (role: PlayerRole) => void;
  onSwitchToProMode: () => void;
  onOpenCentralMonitor: () => void;
  onOpenGddModal: () => void;
  onReturnTitle: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}

const LEVEL_METADATA: Record<
  LearningLevel,
  {
    badge: string;
    title: string;
    subtitle: string;
    unlockedMarkets: string;
    learningGoal: string;
    color: string;
    dotColor: string;
  }
> = {
  1: {
    badge: 'LEVEL 1',
    title: 'Day-Ahead Market ("The Sunny Bargain")',
    subtitle: '100% Certain Weather · 4 Big Time Slots · Merit Order Buckets',
    unlockedMarkets: 'Day-Ahead Market ONLY',
    learningGoal:
      'Stack green €0 bricks to lower the Price Waterline, and drag your EV 🚗 & Laundry 🧺 into Sunny Afternoon to save money!',
    color: 'border-emerald-400 bg-emerald-500/15 text-emerald-200',
    dotColor: 'bg-emerald-400',
  },
  2: {
    badge: 'LEVEL 2',
    title: 'Day-Ahead + Imbalance ("The Cloud Surprise")',
    subtitle: 'Storm Cloud Surprise · Live 50.00 Hz Physics Seesaw',
    unlockedMarkets: 'Day-Ahead → Live 50 Hz Imbalance Seesaw',
    learningGoal:
      'When a storm cloud shatters 1 Solar brick, the 50 Hz Seesaw tilts! Fire backup reserves or discharge home batteries to restore 50.00 Hz.',
    color: 'border-amber-400 bg-amber-500/15 text-amber-200',
    dotColor: 'bg-amber-400',
  },
  3: {
    badge: 'LEVEL 3',
    title: 'Day-Ahead + Intraday + Imbalance ("The Fix-It Shop")',
    subtitle: 'Weather Radar Update · Intraday Conveyor Belt Swap Board',
    unlockedMarkets: 'Day-Ahead → Intraday Swap Board → 50 Hz Seesaw',
    learningGoal:
      'Spot the flashing red hole in your Ghost Blueprint when wind drops, and drag a €60 replacement brick off the Swap Board to avoid a €300 fine!',
    color: 'border-orange-400 bg-orange-500/15 text-orange-200',
    dotColor: 'bg-orange-400',
  },
  4: {
    badge: 'LEVEL 4',
    title: 'Full Dutch Grid & Congestion ("Master of the Grid")',
    subtitle: 'Physical Power Pipes · GOPACS Magnet Tool · Retail Contracts',
    unlockedMarkets: 'All Markets + Regional Power Pipes (GOPACS) + Retail Tariffs',
    learningGoal:
      'Use the Two-Ended GOPACS Magnet (Blue Sponge on overloaded East Pipe + Orange Injector on West Pipe) to relieve pipe overload while keeping 50.00 Hz flat!',
    color: 'border-rose-400 bg-rose-500/15 text-rose-200',
    dotColor: 'bg-rose-400',
  },
};

export const VisualStepByStepBoard: React.FC<VisualStepByStepBoardProps> = ({
  learningLevel,
  onSelectLearningLevel,
  scenario,
  epexPrices,
  contractType,
  onSelectContract,
  hemsSchedule,
  onUpdateHemsBlock,
  hemsResults,
  fuseLimitKw,
  onAddEpexBid,
  intradayOrders,
  onFillIntradayOrder,
  nodes,
  gopacsRequests,
  onSolveGopacsRequest,
  onBoostGopacsBounty,
  tsoState,
  onUpdateTso,
  brpState,
  onUpdateBrp,
  onSwitchToProMode,
  onOpenCentralMonitor,
  onOpenGddModal,
  onReturnTitle,
  isMuted,
  onToggleMute,
}) => {
  // 1-to-3 Player Focus View ('ALL_3' | 'HOUSEHOLD' | 'PRODUCER' | 'GUARDIAN')
  const [archetypeView, setArchetypeView] = useState<
    'ALL_3' | 'HOUSEHOLD' | 'PRODUCER' | 'GUARDIAN'
  >('ALL_3');

  // Selected 4-slot index (Default 2 = Sunny Afternoon)
  const [selectedSlot, setSelectedSlot] = useState<VisualSlotIndex>(2);

  // Level sub-step state ('PLAN_DAY_AHEAD' | 'INTRADAY_FIX' | 'LIVE_DELIVERY' | 'ROUND_COMPLETE')
  const [subStep, setSubStep] = useState<
    'PLAN_DAY_AHEAD' | 'INTRADAY_FIX' | 'LIVE_DELIVERY' | 'ROUND_COMPLETE'
  >('PLAN_DAY_AHEAD');

  // Animated Day Replay progress (0..100%)
  const [isRunningDay, setIsRunningDay] = useState<boolean>(false);
  const [dayReplayProgress, setDayReplayProgress] = useState<number>(0);

  // Diegetic Onboarding: Spotlight Dimming & Ghost Hand in Level 1
  const [spotlightDismissed, setSpotlightDismissed] = useState<boolean>(false);
  const [hasMovedEvToAfternoon, setHasMovedEvToAfternoon] = useState<boolean>(false);
  const [hasMovedLaundryToAfternoon, setHasMovedLaundryToAfternoon] = useState<boolean>(false);

  // Live "What-If" Hover / Drag Preview State
  const [hoveredApplianceSlot, setHoveredApplianceSlot] = useState<{
    appliance: 'EV' | 'LAUNDRY' | 'HEATPUMP' | 'BATTERY';
    targetSlot: VisualSlotIndex;
  } | null>(null);
  const [hoveredGasBrickSlot, setHoveredGasBrickSlot] = useState<VisualSlotIndex | null>(null);
  const [draggedAppliance, setDraggedAppliance] = useState<
    'EV' | 'LAUNDRY' | 'HEATPUMP' | null
  >(null);
  const [draggedIntraBrick, setDraggedIntraBrick] = useState<{
    id: string;
    label: string;
    costEur: number;
  } | null>(null);

  // Producer Supply Bricks per 4 slots (Each slot has green Solar/Wind bricks + optional orange Gas bricks)
  const [slotBuckets, setSlotBuckets] = useState<Record<VisualSlotIndex, BrickItem[]>>({
    0: [
      {
        id: 'n-wind-1',
        type: 'WIND',
        label: '🟢 Wind',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '💨',
      },
      {
        id: 'n-wind-2',
        type: 'WIND',
        label: '🟢 Wind',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '💨',
      },
      {
        id: 'n-gas-1',
        type: 'GAS',
        label: '🟠 Gas',
        costEurMwh: 95,
        costEurKwh: 0.25,
        colorClass: 'bg-amber-500/30 text-amber-200',
        borderClass: 'border-amber-400',
        icon: '🔥',
      },
    ],
    1: [
      {
        id: 'm-wind-1',
        type: 'WIND',
        label: '🟢 Wind',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '💨',
      },
      {
        id: 'm-sun-1',
        type: 'SOLAR',
        label: '🟢 Sun',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '☀️',
      },
      {
        id: 'm-gas-1',
        type: 'GAS',
        label: '🟠 Gas',
        costEurMwh: 110,
        costEurKwh: 0.3,
        colorClass: 'bg-amber-500/30 text-amber-200',
        borderClass: 'border-amber-400',
        icon: '🔥',
      },
    ],
    2: [
      {
        id: 'a-sun-1',
        type: 'SOLAR',
        label: '🟢 Sun',
        costEurMwh: 0,
        costEurKwh: 0.0,
        colorClass: 'bg-emerald-500/35 text-emerald-100',
        borderClass: 'border-emerald-400',
        icon: '☀️',
      },
      {
        id: 'a-sun-2',
        type: 'SOLAR',
        label: '🟢 Sun',
        costEurMwh: 0,
        costEurKwh: 0.0,
        colorClass: 'bg-emerald-500/35 text-emerald-100',
        borderClass: 'border-emerald-400',
        icon: '☀️',
      },
      {
        id: 'a-sun-3',
        type: 'SOLAR',
        label: '🟢 Sun',
        costEurMwh: 0,
        costEurKwh: 0.0,
        colorClass: 'bg-emerald-500/35 text-emerald-100',
        borderClass: 'border-emerald-400',
        icon: '☀️',
      },
      {
        id: 'a-wind-1',
        type: 'WIND',
        label: '🟢 Wind',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/35 text-emerald-100',
        borderClass: 'border-emerald-400',
        icon: '💨',
      },
    ],
    3: [
      {
        id: 'e-wind-1',
        type: 'WIND',
        label: '🟢 Wind',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '💨',
      },
      {
        id: 'e-gas-1',
        type: 'GAS',
        label: '🟠 Gas',
        costEurMwh: 140,
        costEurKwh: 0.38,
        colorClass: 'bg-orange-500/35 text-orange-100',
        borderClass: 'border-orange-400',
        icon: '🔥',
      },
      {
        id: 'e-gas-2',
        type: 'GAS',
        label: '🟠 Gas',
        costEurMwh: 165,
        costEurKwh: 0.45,
        colorClass: 'bg-rose-500/35 text-rose-100',
        borderClass: 'border-rose-400',
        icon: '🔥',
      },
      {
        id: 'e-gas-3',
        type: 'GAS',
        label: '🟠 Peaker Gas',
        costEurMwh: 190,
        costEurKwh: 0.48,
        colorClass: 'bg-rose-500/40 text-rose-100',
        borderClass: 'border-rose-400',
        icon: '🔥',
      },
    ],
  });

  // Level 2 & 3 Blueprint Hole & Seesaw State
  const [cloudShatteredBrick, setCloudShatteredBrick] = useState<boolean>(false);
  const [intradayHoleRepaired, setIntradayHoleRepaired] = useState<boolean>(false);
  const [intradayRepairCostEur, setIntradayRepairCostEur] = useState<number>(0);
  const [customSpareBrickPrice, setCustomSpareBrickPrice] = useState<number>(60);
  const [playerPostedBrickSold, setPlayerPostedBrickSold] = useState<boolean>(false);

  // Level 2 Passive Balancing Actions
  const [tsoBackupFired, setTsoBackupFired] = useState<boolean>(false);
  const [producerGasRamped, setProducerGasRamped] = useState<boolean>(false);
  const [householdPassiveHelped, setHouseholdPassiveHelped] = useState<boolean>(false);
  const [producerImbalanceFineEur, setProducerImbalanceFineEur] = useState<number>(0);
  const [activeBeamSource, setActiveBeamSource] = useState<
    'TSO' | 'PRODUCER' | 'HOUSEHOLD' | null
  >(null);

  // Level 4 GOPACS Two-Ended Magnet State
  const [bountyAttachedOnEast, setBountyAttachedOnEast] = useState<boolean>(true);
  const [spongeSnappedOnEast, setSpongeSnappedOnEast] = useState<boolean>(false);
  const [injectorSnappedOnWest, setInjectorSnappedOnWest] = useState<boolean>(false);
  const [gopacsPuzzleSolved, setGopacsPuzzleSolved] = useState<boolean>(false);

  // Floating Coin Popups
  const [coinPopups, setCoinPopups] = useState<FloatingCoinPopup[]>([]);

  const triggerCoinPopup = (
    text: string,
    positive: boolean,
    zone: FloatingCoinPopup['zone']
  ) => {
    const id = `coin-${Date.now()}-${Math.random()}`;
    setCoinPopups((prev) => [...prev, { id, text, positive, zone }]);
    setTimeout(() => {
      setCoinPopups((prev) => prev.filter((c) => c.id !== id));
    }, 2600);
  };

  // Initialize Level-Specific Setup when `learningLevel` changes
  useEffect(() => {
    setIsRunningDay(false);
    setDayReplayProgress(0);
    setSubStep('PLAN_DAY_AHEAD');
    setCloudShatteredBrick(false);
    setIntradayHoleRepaired(false);
    setIntradayRepairCostEur(0);
    setPlayerPostedBrickSold(false);
    setTsoBackupFired(false);
    setProducerGasRamped(false);
    setHouseholdPassiveHelped(false);
    setProducerImbalanceFineEur(0);
    setSpongeSnappedOnEast(false);
    setInjectorSnappedOnWest(false);
    setGopacsPuzzleSolved(false);
    setBountyAttachedOnEast(true);

    if (learningLevel === 1) {
      // In Level 1, place EV and Laundry initially in the expensive Evening slot (block 6)
      // so the learner discovers dragging them to Sunny Afternoon (block 4)!
      setSpotlightDismissed(false);
      setHasMovedEvToAfternoon(false);
      setHasMovedLaundryToAfternoon(false);
      onUpdateHemsBlock(1, { evMode: 'IDLE', laundryOn: false, heatPumpOn: true });
      onUpdateHemsBlock(4, { evMode: 'IDLE', laundryOn: false, heatPumpOn: true });
      onUpdateHemsBlock(6, { evMode: 'CHARGE_11KW', laundryOn: true, heatPumpOn: true });
    } else {
      setSpotlightDismissed(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learningLevel]);

  // Map the 4 visual slots to household appliance positions
  const applianceSlotMap = useMemo(() => {
    // Find which visual slot (0..3) currently has EV charging, Laundry, and Heat Pump
    const findSlotFor = (pred: (s: HemsBlockSchedule) => boolean): VisualSlotIndex => {
      for (const vs of VISUAL_SLOTS) {
        if (vs.blockIndices.some((bi) => hemsSchedule[bi] && pred(hemsSchedule[bi]))) {
          return vs.slotIndex;
        }
      }
      return 2;
    };

    const evSlot = findSlotFor((s) => s.evMode === 'CHARGE_11KW');
    const laundrySlot = findSlotFor((s) => s.laundryOn);
    const heatPumpSlots = VISUAL_SLOTS.filter((vs) =>
      vs.blockIndices.some((bi) => hemsSchedule[bi]?.heatPumpOn)
    ).map((vs) => vs.slotIndex);

    return { evSlot, laundrySlot, heatPumpSlots };
  }, [hemsSchedule]);

  // Calculate the 4-slot Demand Bricks and Clearing Price (€/kWh & €/MWh)
  const slotMarketMetrics = useMemo(() => {
    return VISUAL_SLOTS.map((vs) => {
      const bricks = slotBuckets[vs.slotIndex] || [];
      const hasEv = applianceSlotMap.evSlot === vs.slotIndex;
      const hasLaundry = applianceSlotMap.laundrySlot === vs.slotIndex;
      const baseBricks = vs.slotIndex === 3 ? 3 : vs.slotIndex === 2 ? 4 : 3;
      const demandBricks = Math.max(
        2,
        Math.min(
          5,
          baseBricks +
            (hasEv && vs.slotIndex === 3 ? 1 : 0) -
            (!hasEv && vs.slotIndex === 3 ? 1 : 0) +
            (hasEv && vs.slotIndex === 2 ? 0 : 0) +
            (hasLaundry && vs.slotIndex === 3 ? 1 : 0)
        )
      );

      // Merit Order Price Waterline: determined by the highest-cost brick needed to meet demandBricks!
      const sortedBricks = [...bricks].sort((a, b) => a.costEurMwh - b.costEurMwh);
      const marginalBrick =
        sortedBricks[Math.min(sortedBricks.length - 1, demandBricks - 1)] ||
        sortedBricks[sortedBricks.length - 1];

      const rawEpexMwh = epexPrices[vs.primaryBlockIndex] ?? 50;
      let clearingEurKwh = 0.02;
      let clearingEurMwh = 20;

      if (vs.slotIndex === 2 && bricks.filter((b) => b.type !== 'GAS').length >= demandBricks) {
        clearingEurKwh = contractType === 'FIXED' ? 0.32 : 0.02;
        clearingEurMwh = 20;
      } else if (marginalBrick && marginalBrick.type === 'GAS') {
        clearingEurKwh = marginalBrick.costEurKwh;
        clearingEurMwh = marginalBrick.costEurMwh;
      } else {
        clearingEurMwh = Math.max(0, rawEpexMwh);
        clearingEurKwh = Number(Math.max(0.02, (rawEpexMwh + 130) / 1000).toFixed(2));
      }

      // Apply clean canonical prices in Level 1 so it matches the visual walkthrough
      if (learningLevel === 1) {
        const gasCount = bricks.filter((b) => b.type === 'GAS').length;
        if (vs.slotIndex === 0) {
          clearingEurKwh = 0.25;
          clearingEurMwh = 65;
        } else if (vs.slotIndex === 1) {
          clearingEurKwh = 0.3;
          clearingEurMwh = 85;
        } else if (vs.slotIndex === 2) {
          clearingEurKwh = gasCount > 0 ? 0.18 : 0.02;
          clearingEurMwh = gasCount > 0 ? 110 : 15;
        } else if (vs.slotIndex === 3) {
          clearingEurKwh = hasEv ? 0.45 : 0.32;
          clearingEurMwh = hasEv ? 185 : 120;
        }
      }

      return {
        slotIndex: vs.slotIndex,
        demandBricks,
        supplyBricks: bricks.length,
        clearingEurKwh,
        clearingEurMwh,
        isCheapGreen: clearingEurKwh <= 0.08,
        isExpensiveRed: clearingEurKwh >= 0.35,
      };
    });
  }, [slotBuckets, applianceSlotMap, epexPrices, contractType, learningLevel]);

  // Move EV or Laundry to a target 4-slot index
  const handleMoveApplianceToSlot = (
    appliance: 'EV' | 'LAUNDRY' | 'HEATPUMP',
    targetSlot: VisualSlotIndex
  ) => {
    sound.playClick(660);
    const targetBlock = VISUAL_SLOTS[targetSlot].primaryBlockIndex;

    if (appliance === 'EV') {
      // Clear EV from other blocks and set on targetBlock
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((bi) => {
        if (bi === targetBlock) {
          onUpdateHemsBlock(bi, { evMode: 'CHARGE_11KW' });
        } else if (hemsSchedule[bi]?.evMode === 'CHARGE_11KW') {
          onUpdateHemsBlock(bi, { evMode: 'IDLE' });
        }
      });

      if (targetSlot === 2) {
        setHasMovedEvToAfternoon(true);
        setSpotlightDismissed(true);
        sound.playAuctionClear();
        triggerCoinPopup('+€ 8.00 SAVED! 💰', true, 'HOUSEHOLD');
      } else if (targetSlot === 3) {
        triggerCoinPopup('-€ 8.00 Peak Tariff! 💸', false, 'HOUSEHOLD');
      }
    } else if (appliance === 'LAUNDRY') {
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((bi) => {
        onUpdateHemsBlock(bi, { laundryOn: bi === targetBlock });
      });
      if (targetSlot === 2) {
        setHasMovedLaundryToAfternoon(true);
        sound.playGopacsMatch();
        triggerCoinPopup('+€ 4.00 SAVED! 💰', true, 'HOUSEHOLD');
      }
    } else if (appliance === 'HEATPUMP') {
      const curOn = hemsSchedule[targetBlock]?.heatPumpOn;
      onUpdateHemsBlock(targetBlock, { heatPumpOn: !curOn });
    }
  };

  // Add or Remove a Producer Brick in a slot's Glass Energy Bucket
  const handleAddBrickToBucket = (
    slotIdx: VisualSlotIndex,
    brickType: 'SOLAR' | 'WIND' | 'GAS'
  ) => {
    sound.playClick(620);
    const newBrick: BrickItem =
      brickType === 'SOLAR'
        ? {
            id: `sun-${Date.now()}`,
            type: 'SOLAR',
            label: '🟢 Sun',
            costEurMwh: 0,
            costEurKwh: 0.02,
            colorClass: 'bg-emerald-500/35 text-emerald-100',
            borderClass: 'border-emerald-400',
            icon: '☀️',
          }
        : brickType === 'WIND'
        ? {
            id: `wind-${Date.now()}`,
            type: 'WIND',
            label: '🟢 Wind',
            costEurMwh: 0,
            costEurKwh: 0.02,
            colorClass: 'bg-emerald-500/35 text-emerald-100',
            borderClass: 'border-emerald-400',
            icon: '💨',
          }
        : {
            id: `gas-${Date.now()}`,
            type: 'GAS',
            label: '🟠 Gas',
            costEurMwh: 110,
            costEurKwh: 0.38,
            colorClass: 'bg-amber-500/35 text-amber-100',
            borderClass: 'border-amber-400',
            icon: '🔥',
          };

    setSlotBuckets((prev) => ({
      ...prev,
      [slotIdx]: [...(prev[slotIdx] || []).slice(0, 5), newBrick],
    }));

    onAddEpexBid({
      owner: 'Producer_You',
      isPlayer: true,
      type: 'SUPPLY',
      blockIndex: VISUAL_SLOTS[slotIdx].primaryBlockIndex,
      volumeMw: 150,
      priceEurMwh: newBrick.costEurMwh,
      assetLabel: newBrick.label,
    });
  };

  const handleRemoveTopBrick = (slotIdx: VisualSlotIndex) => {
    sound.playClick(480);
    setSlotBuckets((prev) => {
      const cur = prev[slotIdx] || [];
      if (cur.length <= 1) return prev;
      return {
        ...prev,
        [slotIdx]: cur.slice(0, -1),
      };
    });
  };

  // Physics-accurate 50.00 Hz Seesaw Calculation
  // Exact Equation: f_t = 50.00 + (ΔP_sys / 1000) where 1 Brick = 180 MW
  const seesawPhysics = useMemo(() => {
    const demandBricks = 4;
    let supplyBricks = 4;

    if (learningLevel === 2 && subStep === 'LIVE_DELIVERY') {
      if (cloudShatteredBrick) supplyBricks -= 1;
      if (tsoBackupFired) supplyBricks += 1;
      if (producerGasRamped) supplyBricks += 1;
      if (householdPassiveHelped) supplyBricks += 1;
    } else if (learningLevel === 3) {
      if (subStep === 'INTRADAY_FIX' && !intradayHoleRepaired) {
        supplyBricks = 3;
      } else if (subStep === 'LIVE_DELIVERY') {
        supplyBricks = intradayHoleRepaired ? 4 : 3;
        if (tsoBackupFired || producerGasRamped || householdPassiveHelped) {
          supplyBricks = Math.min(4, supplyBricks + 1);
        }
      }
    } else if (learningLevel === 4) {
      // If player only snapped one end of the GOPACS magnet without the counter-end, national seesaw tilts!
      if (spongeSnappedOnEast && !injectorSnappedOnWest) {
        supplyBricks = 2; // Soaked up 2 bricks in East without injecting in West!
      } else if (!spongeSnappedOnEast && injectorSnappedOnWest) {
        supplyBricks = 6; // Injected 2 bricks in West without soaking up in East!
      } else {
        supplyBricks = 4;
      }
    }

    const brickDiff = supplyBricks - demandBricks;
    const deltaPMw = brickDiff * 180; // 1 Brick = 180 MW -> -1 Brick = -180 MW -> 49.82 Hz!
    const K_f = 1000; // Exact System Inertia Constant K_f = 1,000 MW/Hz
    const frequencyHz = Number(
      Math.max(49.45, Math.min(50.55, 50.0 + deltaPMw / K_f)).toFixed(2)
    );
    // Positive tiltDeg = right side (Demand) drops down (Shortage < 50 Hz)
    const tiltDeg = Math.max(-16, Math.min(16, -brickDiff * 11));

    return {
      supplyBricks,
      demandBricks,
      brickDiff,
      deltaPMw,
      frequencyHz,
      tiltDeg,
      isShortage: brickDiff < 0,
      isSurplus: brickDiff > 0,
      isBalanced: brickDiff === 0,
    };
  }, [
    learningLevel,
    subStep,
    cloudShatteredBrick,
    tsoBackupFired,
    producerGasRamped,
    householdPassiveHelped,
    intradayHoleRepaired,
    spongeSnappedOnEast,
    injectorSnappedOnWest,
  ]);

  // Run Day / Advance Step Handler
  const handleRunDayOrNextPhase = () => {
    sound.playPhaseAdvance();

    if (learningLevel === 1) {
      // Level 1: 15-second animated sun/moon sweep -> Round Complete!
      setIsRunningDay(true);
      setDayReplayProgress(0);
      return;
    }

    if (learningLevel === 2) {
      if (subStep === 'PLAN_DAY_AHEAD') {
        // Trigger Phase 2: Live Delivery & Storm Cloud Surprise!
        setSubStep('LIVE_DELIVERY');
        setSelectedSlot(2); // Afternoon
        setCloudShatteredBrick(true);
        setProducerImbalanceFineEur(300);
        sound.playAlertWarning();
        triggerCoinPopup('-€ 300 Imbalance Fine! ⛈️', false, 'PRODUCER');
        return;
      }
      if (subStep === 'LIVE_DELIVERY') {
        setSubStep('ROUND_COMPLETE');
        sound.playAuctionClear();
        return;
      }
    }

    if (learningLevel === 3) {
      if (subStep === 'PLAN_DAY_AHEAD') {
        // Trigger Phase 2: Intraday Weather Radar Alert & Swap Board!
        setSubStep('INTRADAY_FIX');
        setSelectedSlot(2);
        sound.playAlertWarning();
        return;
      }
      if (subStep === 'INTRADAY_FIX') {
        setSubStep('LIVE_DELIVERY');
        if (!intradayHoleRepaired) {
          setProducerImbalanceFineEur(300);
          sound.playAlertWarning();
          triggerCoinPopup('-€ 300 Unfixed Blueprint Fine!', false, 'PRODUCER');
        } else {
          sound.playAuctionClear();
          triggerCoinPopup('50.00 Hz Perfect Delivery! ✅', true, 'SEESAW');
        }
        return;
      }
      if (subStep === 'LIVE_DELIVERY') {
        setSubStep('ROUND_COMPLETE');
        sound.playAuctionClear();
        return;
      }
    }

    if (learningLevel === 4) {
      if (subStep === 'PLAN_DAY_AHEAD') {
        setSubStep('INTRADAY_FIX');
        sound.playAlertWarning();
        return;
      }
      if (subStep === 'INTRADAY_FIX') {
        setSubStep('LIVE_DELIVERY');
        sound.playPhaseAdvance();
        return;
      }
      if (subStep === 'LIVE_DELIVERY') {
        setSubStep('ROUND_COMPLETE');
        sound.playAuctionClear();
        return;
      }
    }
  };

  // Animate the Day Replay Sweep in Level 1
  useEffect(() => {
    if (!isRunningDay) return;
    const interval = setInterval(() => {
      setDayReplayProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsRunningDay(false);
          setSubStep('ROUND_COMPLETE');
          sound.playAuctionClear();
          return 100;
        }
        const next = prev + 4;
        const slotIdx = Math.min(3, Math.floor(next / 25)) as VisualSlotIndex;
        setSelectedSlot(slotIdx);
        return next;
      });
    }, 180);
    return () => clearInterval(interval);
  }, [isRunningDay]);

  // Level 2 Passive Balancing Handlers
  const handleFireTsoBackup = () => {
    if (tsoBackupFired) return;
    sound.playGopacsMatch();
    setTsoBackupFired(true);
    setActiveBeamSource('TSO');
    onUpdateTso({ manualMfrrdaActivatedMw: 180, systemFrequencyHz: 50.0 });
    triggerCoinPopup('🚀 Backup Fired! 50.00 Hz Restored!', true, 'SEESAW');
    setTimeout(() => setActiveBeamSource(null), 1800);
  };

  const handleRampProducerGas = () => {
    if (producerGasRamped) return;
    sound.playGopacsMatch();
    setProducerGasRamped(true);
    setActiveBeamSource('PRODUCER');
    setProducerImbalanceFineEur((prev) => Math.max(0, prev - 200));
    onUpdateBrp({ liveOverrideMw: 180 });
    triggerCoinPopup('🔥 Gas Ramped! Saved €200 in Fines!', true, 'PRODUCER');
    setTimeout(() => setActiveBeamSource(null), 1800);
  };

  const handleHouseholdPassiveBalance = () => {
    if (householdPassiveHelped) return;
    sound.playAuctionClear();
    setHouseholdPassiveHelped(true);
    setActiveBeamSource('HOUSEHOLD');
    onUpdateHemsBlock(4, { batteryMode: 'DISCHARGE', evMode: 'IDLE' });
    triggerCoinPopup('+€ 300 Passive Balancing Bonus! 💰', true, 'HOUSEHOLD');
    setTimeout(() => setActiveBeamSource(null), 1800);
  };

  // Level 3 Intraday Hole Repair Handler
  const handleRepairIntradayHole = (brickLabel: string, costEur: number) => {
    if (intradayHoleRepaired) return;
    sound.playAuctionClear();
    setIntradayHoleRepaired(true);
    setIntradayRepairCostEur(costEur);
    if (intradayOrders[0]) {
      onFillIntradayOrder(intradayOrders[0].id);
    }
    triggerCoinPopup(
      `✅ Fixed with ${brickLabel} (-€${costEur} vs -€300 Fine = +€${300 - costEur} Saved!)`,
      true,
      'PRODUCER'
    );
  };

  // Level 4 GOPACS Two-Ended Magnet Handlers
  const handleSnapBlueSpongeEast = () => {
    sound.playClick(640);
    const nextEast = !spongeSnappedOnEast;
    setSpongeSnappedOnEast(nextEast);
    if (nextEast && injectorSnappedOnWest) {
      setGopacsPuzzleSolved(true);
      sound.playAuctionClear();
      if (gopacsRequests[0]) {
        onSolveGopacsRequest(gopacsRequests[0].id, 'NODE_WEST');
      }
      triggerCoinPopup('🪙 +€ 50 GOPACS Bounty Claimed! 50.00 Hz Flat!', true, 'PIPE');
    } else {
      setGopacsPuzzleSolved(false);
    }
  };

  const handleSnapOrangeInjectorWest = () => {
    sound.playClick(700);
    const nextWest = !injectorSnappedOnWest;
    setInjectorSnappedOnWest(nextWest);
    if (spongeSnappedOnEast && nextWest) {
      setGopacsPuzzleSolved(true);
      sound.playAuctionClear();
      if (gopacsRequests[0]) {
        onSolveGopacsRequest(gopacsRequests[0].id, 'NODE_WEST');
      }
      triggerCoinPopup('🪙 +€ 50 GOPACS Bounty Claimed! 50.00 Hz Flat!', true, 'PIPE');
    } else {
      setGopacsPuzzleSolved(false);
    }
  };

  // Visual Micro-Badges (Goal Icons at Top of Screen)
  const evChargedGoalMet =
    applianceSlotMap.evSlot === 2 ||
    applianceSlotMap.evSlot === 0 ||
    hemsResults.some((r) => r.evSocPct >= 80);
  const houseWarmGoalMet = hemsResults.every((r) => r.indoorTempC >= 19.0);
  const laundryGoalMet = hemsSchedule.some((s) => s.laundryOn);
  const fuseSafeGoalMet = hemsResults.every((r) => !r.fuseTripped);

  // Household Wallet Savings calculation
  const householdSavingsEur = useMemo(() => {
    let saved = 0;
    if (applianceSlotMap.evSlot === 2) saved += 8;
    else if (applianceSlotMap.evSlot === 0) saved += 4;
    else if (applianceSlotMap.evSlot === 3) saved -= 6;

    if (applianceSlotMap.laundrySlot === 2) saved += 4;
    else if (applianceSlotMap.laundrySlot === 3) saved -= 3;

    if (householdPassiveHelped) saved += 300;
    if (gopacsPuzzleSolved) saved += 50;
    return saved;
  }, [
    applianceSlotMap.evSlot,
    applianceSlotMap.laundrySlot,
    householdPassiveHelped,
    gopacsPuzzleSolved,
  ]);

  // Dynamic 1-Sentence Spotlight Coach Bubble
  const coachInstruction = useMemo(() => {
    if (learningLevel === 1) {
      if (applianceSlotMap.evSlot === 3) {
        return {
          stepBadge: 'STEP 1 OF 2',
          text: 'Drag the Electric Car 🚗 from expensive Evening (€0.45) to Sunny Afternoon (€0.02!) — or click the Afternoon slot!',
          targetZone: 'HOUSEHOLD',
        };
      }
      if (applianceSlotMap.laundrySlot === 3) {
        return {
          stepBadge: 'STEP 2 OF 2',
          text: 'Awesome (+€8 Saved)! Now drag the Washing Machine 🧺 into Sunny Afternoon (€0.02!) to save another +€4!',
          targetZone: 'HOUSEHOLD',
        };
      }
      return {
        stepBadge: 'READY TO RUN!',
        text: 'Your home is scheduled on 100% cheap afternoon solar! Click [RUN DAY ▶️] in the top bar to watch your day!',
        targetZone: 'HEADER',
      };
    }

    if (learningLevel === 2) {
      if (subStep === 'PLAN_DAY_AHEAD') {
        return {
          stepBadge: 'PHASE 1: DAY-AHEAD',
          text: 'Your 4-Brick Solar Blueprint is locked in for Afternoon ☀️. Click [RUN LIVE DELIVERY ▶️] to see what happens when weather changes!',
          targetZone: 'HEADER',
        };
      }
      if (seesawPhysics.isShortage) {
        return {
          stepBadge: '🚨 49.82 Hz SHORTAGE!',
          text: 'A storm cloud shattered 1 Solar Brick! Click [🔋 DISCHARGE BATTERY (+€300)] or [🚀 FIRE BACKUP TURBINE] to level the 50.00 Hz Seesaw!',
          targetZone: 'SEESAW',
        };
      }
      return {
        stepBadge: '✅ 50.00 Hz BALANCED!',
        text: 'You leveled the 50.00 Hz Seesaw! Click [FINISH ROUND ➡️] to see how Level 3 prevents imbalance fines.',
        targetZone: 'HEADER',
      };
    }

    if (learningLevel === 3) {
      if (subStep === 'PLAN_DAY_AHEAD') {
        return {
          stepBadge: 'PHASE 1: LOCK BLUEPRINT',
          text: 'Your Day-Ahead E-Program promises 4 Wind/Solar Bricks in Afternoon. Click [OPEN INTRADAY RADAR ▶️]!',
          targetZone: 'HEADER',
        };
      }
      if (subStep === 'INTRADAY_FIX' && !intradayHoleRepaired) {
        return {
          stepBadge: 'PHASE 2: INTRADAY SWAP BOARD',
          text: 'Wind dropped! Drag or click the [🔋 €60 Battery Brick] from the Swap Board into your flashing red [🚨 HOLE] to avoid a -€300 fine!',
          targetZone: 'SWAP_BOARD',
        };
      }
      return {
        stepBadge: '✅ BLUEPRINT REPAIRED!',
        text: 'Your Ghost Blueprint is 100% solid green! Click [RUN LIVE 50Hz DELIVERY ▶️] to breeze through delivery with €0 fines!',
        targetZone: 'HEADER',
      };
    }

    // Level 4
    if (!gopacsPuzzleSolved) {
      return {
        stepBadge: '🚨 EAST PIPE OVERLOAD (5/3 BRICKS)',
        text: 'Use the Two-Ended Magnet: Click [🔵 1. Snap Blue Sponge on East Pipe (-2 Bricks)] AND [🟠 2. Snap Orange Injector on West Pipe (+2 Bricks)]!',
        targetZone: 'PIPE',
      };
    }
    return {
      stepBadge: '🏆 GRID GUARDIAN MASTER!',
      text: 'East Pipe is calm green (3/3 Bricks) AND the 50.00 Hz Seesaw stayed flat! Click [COMPLETE LEVEL 4 ▶️]!',
      targetZone: 'HEADER',
    };
  }, [
    learningLevel,
    applianceSlotMap.evSlot,
    applianceSlotMap.laundrySlot,
    subStep,
    seesawPhysics.isShortage,
    intradayHoleRepaired,
    gopacsPuzzleSolved,
  ]);

  // What-If Hover Preview calculations for Household Main Fuse & Wallet
  const hoverFusePreview = useMemo(() => {
    if (!hoveredApplianceSlot) return null;
    const slotIdx = hoveredApplianceSlot.targetSlot;
    const metric = slotMarketMetrics[slotIdx];
    const isPeakSlot = slotIdx === 3;
    const projectedKw = isPeakSlot ? 19.5 : 14.8; // Evening already has base cooking + heat pump + EV = 19.5 kW > 17.25 kW!
    const willOverload = projectedKw > fuseLimitKw;
    const deltaEur =
      hoveredApplianceSlot.appliance === 'EV'
        ? slotIdx === 2
          ? '+€8.00 Saved!'
          : slotIdx === 3
          ? '-€8.00 Expensive!'
          : '+€3.00 Saved'
        : slotIdx === 2
        ? '+€4.00 Saved!'
        : '-€3.50 Cost';

    return {
      slotIdx,
      projectedKw,
      willOverload,
      deltaEur,
      slotPrice: metric.clearingEurKwh,
    };
  }, [hoveredApplianceSlot, slotMarketMetrics, fuseLimitKw]);

  const showLevel1GhostHand =
    learningLevel === 1 &&
    !spotlightDismissed &&
    !hasMovedEvToAfternoon &&
    applianceSlotMap.evSlot === 3;

  const activeLevelMeta = LEVEL_METADATA[learningLevel];

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#070B12] text-slate-100 select-none">
      {/* ================================================================== */}
      {/* DIEGETIC SPOTLIGHT DIMMING OVERLAY (First 30s of Level 1)          */}
      {/* ================================================================== */}
      {showLevel1GhostHand && (
        <div
          onClick={() => setSpotlightDismissed(true)}
          className="pointer-events-auto fixed inset-0 z-30 bg-black/65 transition-opacity duration-500 flex items-end justify-center pb-6"
        >
          <div className="rounded-full border border-emerald-400/60 bg-slate-900/95 px-5 py-2 text-xs font-bold text-emerald-300 shadow-2xl flex items-center gap-2">
            <span>👆 Drag or click 🚗 Car into ☀️ Afternoon (€0.02!) to start</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setSpotlightDismissed(true);
              }}
              className="ml-2 rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300 hover:text-white"
            >
              Skip Hint
            </button>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* ZONE 1: TOP VISUAL HEADER (Level Selector, Sky Ribbon & 50Hz Seesaw)*/}
      {/* ================================================================== */}
      <header className="relative z-20 border-b border-slate-800/90 bg-[#0B111E] px-4 py-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Brand + 4-Level Step-by-Step Selector Pill */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onReturnTitle}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs font-extrabold tracking-tight text-white hover:border-amber-400 transition-colors"
            >
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              <span>GRIDLOCK NL</span>
            </button>

            {/* 4-Level Progression Pill */}
            <div className="flex items-center rounded-xl border border-slate-800 bg-[#070B12] p-1 gap-1">
              {([1, 2, 3, 4] as LearningLevel[]).map((lvl) => {
                const isSelected = learningLevel === lvl;
                const labels: Record<LearningLevel, string> = {
                  1: '🟢 Lv.1 Day-Ahead',
                  2: '🟡 Lv.2 +50Hz Seesaw',
                  3: '🟠 Lv.3 +Intraday Fix',
                  4: '🔴 Lv.4 +Grid Pipes',
                };
                return (
                  <button
                    key={lvl}
                    id={`level-pill-${lvl}`}
                    onClick={() => {
                      sound.playClick(520 + lvl * 40);
                      onSelectLearningLevel(lvl);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all whitespace-nowrap ${
                      isSelected
                        ? 'bg-sky-500 text-slate-950 shadow-md scale-[1.02]'
                        : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    {labels[lvl]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center: Visual Micro-Badges (Goal Icons Instead of Paragraphs) */}
          <div className="flex items-center gap-2">
            <div
              title="Goal 1: Electric Car Charged ≥ 80%"
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono font-bold transition-all ${
                evChargedGoalMet
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              <span>🚗🔋 80%</span>
              {evChargedGoalMet && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
            </div>

            <div
              title="Goal 2: House Comfort Temp ≥ 20°C"
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono font-bold transition-all ${
                houseWarmGoalMet
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              <span>🌡️🏠 20°C</span>
              {houseWarmGoalMet && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
            </div>

            <div
              title="Goal 3: Laundry Completed (1/1)"
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono font-bold transition-all ${
                laundryGoalMet
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              <span>🧺✨ 1/1</span>
              {laundryGoalMet && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
            </div>

            <div
              title="Main Fuse 3×25A (17.25 kW) Safety Check"
              className={`hidden sm:flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono font-bold transition-all ${
                fuseSafeGoalMet
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-500 bg-rose-500/20 text-rose-300 animate-pulse'
              }`}
            >
              <span>⚡Fuse ≤17.25kW</span>
              {fuseSafeGoalMet ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
              )}
            </div>
          </div>

          {/* Right: 1-3 Player Seat View + Pro Mode & Audio */}
          <div className="flex items-center gap-1.5">
            <div className="hidden xl:flex items-center rounded-lg border border-slate-800 bg-[#070B12] p-0.5 text-[11px] font-bold">
              <button
                onClick={() => setArchetypeView('ALL_3')}
                className={`rounded px-2 py-1 transition-colors ${
                  archetypeView === 'ALL_3'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                👁️ All 3 Seats
              </button>
              <button
                onClick={() => setArchetypeView('PRODUCER')}
                className={`rounded px-2 py-1 transition-colors ${
                  archetypeView === 'PRODUCER'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                ⚡ P2 Producer
              </button>
              <button
                onClick={() => setArchetypeView('GUARDIAN')}
                className={`rounded px-2 py-1 transition-colors ${
                  archetypeView === 'GUARDIAN'
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                ⚖️ P3 Grid
              </button>
              <button
                onClick={() => setArchetypeView('HOUSEHOLD')}
                className={`rounded px-2 py-1 transition-colors ${
                  archetypeView === 'HOUSEHOLD'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                🏠 P1 Home
              </button>
            </div>

            <button
              onClick={onSwitchToProMode}
              title="Switch to 6-Role Pro Control Room & 8-Block Telemetry"
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:border-sky-400 hover:text-white transition-colors"
            >
              <Sliders className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden md:inline">Pro 6-Role Desk</span>
            </button>

            <button
              onClick={onOpenCentralMonitor}
              title="Open Full-Page Central Market Screen"
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:border-amber-400 hover:text-white transition-colors"
            >
              <Globe className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden md:inline">World Map</span>
            </button>

            <button
              onClick={onOpenGddModal}
              title="View Math & Physics Equations Spec"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white transition-colors"
            >
              <BookOpen className="h-3.5 w-3.5 text-sky-400" />
            </button>

            <button
              onClick={onToggleMute}
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white transition-colors"
              aria-label="Toggle audio"
            >
              {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Sub-Bar: Animated Day/Night Sky Ribbon + Live 50.00 Hz Seesaw Header + Primary Action CTA */}
        <div className="mt-2 grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
          {/* Animated Sky Ribbon (4 Big Time Slots) */}
          <div className="lg:col-span-5 relative overflow-hidden rounded-xl border border-slate-800 bg-gradient-to-r from-indigo-950/90 via-sky-900/50 to-purple-950/90 p-1.5">
            {isRunningDay && (
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-10 bg-amber-400/25 blur-md transition-all duration-150"
                style={{ left: `${dayReplayProgress}%` }}
              />
            )}
            <div className="grid grid-cols-4 gap-1.5 relative z-10">
              {VISUAL_SLOTS.map((vs) => {
                const metric = slotMarketMetrics[vs.slotIndex];
                const isSelected = selectedSlot === vs.slotIndex;
                return (
                  <button
                    key={vs.slotIndex}
                    onClick={() => {
                      sound.playClick(500 + vs.slotIndex * 50);
                      setSelectedSlot(vs.slotIndex);
                    }}
                    className={`rounded-lg border px-2 py-1.5 text-left transition-all ${
                      isSelected
                        ? 'border-white bg-slate-900/90 shadow-md ring-1 ring-white/40'
                        : 'border-slate-700/60 bg-slate-950/60 hover:bg-slate-900/70'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>
                        {vs.icon} {vs.name}
                      </span>
                      {vs.slotIndex === 2 &&
                        learningLevel === 2 &&
                        subStep === 'LIVE_DELIVERY' && (
                          <span className="animate-bounce text-xs">⛈️</span>
                        )}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between font-mono text-[11px]">
                      <span
                        className={`font-extrabold ${
                          metric.isCheapGreen
                            ? 'text-emerald-400'
                            : metric.isExpensiveRed
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }`}
                      >
                        €{metric.clearingEurKwh.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {metric.supplyBricks}/{metric.demandBricks}🧱
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live 50.00 Hz Physics Seesaw Pill (Always visible, tilts with exact f_t = 50 + ΔP/1000) */}
          <div className="lg:col-span-4 flex items-center justify-between rounded-xl border border-slate-800 bg-[#070B12] px-3 py-1.5">
            <div className="flex items-center gap-2">
              <div className="text-left">
                <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
                  <span>NATIONAL 50Hz SEESAW</span>
                  <span className="text-sky-400">(f = 50 + ΔP/1000)</span>
                </div>
                <div className="flex items-center gap-2 font-mono">
                  <span
                    className={`text-sm font-extrabold ${
                      seesawPhysics.isBalanced
                        ? 'text-emerald-400'
                        : 'text-rose-400 animate-pulse'
                    }`}
                  >
                    {seesawPhysics.frequencyHz.toFixed(2)} Hz
                  </span>
                  <span className="text-[11px] text-slate-400">
                    ({seesawPhysics.deltaPMw >= 0 ? `+${seesawPhysics.deltaPMw}` : seesawPhysics.deltaPMw}{' '}
                    MW)
                  </span>
                </div>
              </div>
            </div>

            {/* Mini Visual Seesaw SVG */}
            <div className="w-28 h-10 flex flex-col items-center justify-center">
              <div
                className="w-24 h-2 rounded-full transition-transform duration-500 flex items-center justify-between px-1"
                style={{
                  transform: `rotate(${seesawPhysics.tiltDeg}deg)`,
                  background: seesawPhysics.isBalanced
                    ? 'linear-gradient(90deg, #10B981, #38BDF8)'
                    : '#F43F5E',
                }}
              >
                <span className="text-[9px] -mt-3 font-mono font-bold text-emerald-300">
                  ⚡{seesawPhysics.supplyBricks}
                </span>
                <span className="text-[9px] -mt-3 font-mono font-bold text-amber-300">
                  🏠{seesawPhysics.demandBricks}
                </span>
              </div>
              <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[8px] border-b-slate-400 mt-0.5" />
            </div>
          </div>

          {/* Primary Step / Run Day Action Button */}
          <div className="lg:col-span-3 flex items-center justify-end gap-2">
            <button
              id="primary-run-day-btn"
              onClick={handleRunDayOrNextPhase}
              disabled={isRunningDay}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg hover:brightness-110 transition-all cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                {isRunningDay
                  ? `Running Day... ${dayReplayProgress}%`
                  : learningLevel === 1
                  ? 'RUN DAY ▶️ (15s Replay)'
                  : learningLevel === 2 && subStep === 'PLAN_DAY_AHEAD'
                  ? 'RUN LIVE DELIVERY ▶️'
                  : learningLevel === 3 && subStep === 'PLAN_DAY_AHEAD'
                  ? 'OPEN INTRADAY RADAR ▶️'
                  : learningLevel === 3 && subStep === 'INTRADAY_FIX'
                  ? 'RUN LIVE 50Hz DELIVERY ▶️'
                  : 'COMPLETE ROUND & STARS ⭐'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ================================================================== */}
      {/* ZONE 3: INTEGRATED 1-SENTENCE SPOTLIGHT COACH BANNER               */}
      {/* ================================================================== */}
      <div className="relative z-20 bg-slate-900/90 border-b border-slate-800 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-md bg-amber-500 px-2 py-0.5 font-mono text-[10px] font-extrabold text-slate-950">
            {coachInstruction.stepBadge}
          </span>
          <span className="font-semibold text-white">{coachInstruction.text}</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
          <span className="hidden md:inline">{activeLevelMeta.unlockedMarkets}</span>
        </div>
      </div>

      {/* ================================================================== */}
      {/* ZONE 2: CENTER INTERACTIVE 3-COLUMN VISUAL GAME BOARD              */}
      {/* ================================================================== */}
      <main className="relative flex-1 min-h-0 overflow-y-auto p-3 lg:p-4">
        <div
          className={`grid grid-cols-1 gap-4 h-full ${
            archetypeView === 'ALL_3' ? 'lg:grid-cols-12' : 'lg:grid-cols-1 max-w-4xl mx-auto'
          }`}
        >
          {/* ============================================================== */}
          {/* COLUMN 1: ⚡ PRODUCER VIEW (Energy Buckets & Ghost Blueprint)   */}
          {/* ============================================================== */}
          {(archetypeView === 'ALL_3' || archetypeView === 'PRODUCER') && (
            <section
              className={`${
                archetypeView === 'ALL_3' ? 'lg:col-span-4' : ''
              } flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0B1220] p-4 relative overflow-hidden`}
            >
              {/* Floating Coin Popups for Producer */}
              {coinPopups
                .filter((c) => c.zone === 'PRODUCER')
                .map((c) => (
                  <div
                    key={c.id}
                    className={`pointer-events-none absolute top-10 right-4 z-40 rounded-xl border px-3 py-1.5 font-mono text-xs font-extrabold shadow-xl animate-bounce ${
                      c.positive
                        ? 'border-emerald-400 bg-emerald-950/95 text-emerald-300'
                        : 'border-rose-500 bg-rose-950/95 text-rose-300'
                    }`}
                  >
                    {c.text}
                  </div>
                ))}

              <div className="space-y-3">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20 border border-amber-400/50 text-base">
                      ⚡
                    </div>
                    <div>
                      <div className="text-[10px] font-mono font-bold uppercase text-amber-400">
                        PLAYER 2 · SUPPLY SIDE (BRP)
                      </div>
                      <h2 className="text-sm font-extrabold text-white">
                        {learningLevel >= 2 && subStep !== 'PLAN_DAY_AHEAD'
                          ? 'Ghost Blueprint & E-Program'
                          : 'Day-Ahead Energy Buckets'}
                      </h2>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-[10px] text-slate-400">PRODUCER WALLET</div>
                    <div
                      className={`text-sm font-extrabold ${
                        producerImbalanceFineEur > 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {producerImbalanceFineEur > 0
                        ? `-€${producerImbalanceFineEur} Fine`
                        : intradayRepairCostEur > 0
                        ? `+€${420 - intradayRepairCostEur} Net`
                        : '+€420 Earned'}
                    </div>
                  </div>
                </div>

                {/* Metaphor 1: The 4 Glass Energy Buckets & Lego Bricks */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-300">
                      1. Glass Energy Buckets (Merit Order Q_S = Q_D)
                    </span>
                    <span className="font-mono text-[11px] text-sky-400">
                      Click slot to inspect
                    </span>
                  </div>

                  {/* 4 Vertical Glass Buckets Side-by-Side */}
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {VISUAL_SLOTS.map((vs) => {
                      const bricks = slotBuckets[vs.slotIndex] || [];
                      const metric = slotMarketMetrics[vs.slotIndex];
                      const isSelected = selectedSlot === vs.slotIndex;
                      const isHoveredGas = hoveredGasBrickSlot === vs.slotIndex;
                      const previewPriceKwh = isHoveredGas
                        ? Math.max(metric.clearingEurKwh, 0.38)
                        : metric.clearingEurKwh;

                      return (
                        <div
                          key={vs.slotIndex}
                          onClick={() => setSelectedSlot(vs.slotIndex)}
                          className={`cursor-pointer flex flex-col items-center rounded-xl border p-2 transition-all ${
                            isSelected
                              ? 'border-amber-400 bg-slate-900/95 shadow-lg'
                              : 'border-slate-800 bg-[#070B12] hover:border-slate-700'
                          }`}
                        >
                          <div className="text-[11px] font-bold text-white">
                            {vs.icon} {vs.name}
                          </div>

                          {/* Price Waterline Badge */}
                          <div
                            className={`mt-1 rounded px-1.5 py-0.5 font-mono text-[11px] font-extrabold ${
                              isHoveredGas
                                ? 'bg-amber-500/30 text-amber-200 border border-dashed border-amber-300'
                                : metric.isCheapGreen
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : metric.isExpensiveRed
                                ? 'bg-rose-500/25 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            €{previewPriceKwh.toFixed(2)}
                          </div>

                          {/* The Glass Container */}
                          <div className="relative mt-2 h-36 w-full rounded-b-xl border-2 border-t-0 border-sky-400/50 bg-sky-950/20 p-1.5 flex flex-col-reverse justify-start gap-1 overflow-hidden">
                            {/* Demand Waterline Marker */}
                            <div
                              className="pointer-events-none absolute left-0 right-0 z-20 border-t-2 border-dashed border-sky-300 flex items-center justify-between px-1"
                              style={{
                                bottom: `${Math.min(92, metric.demandBricks * 22)}%`,
                              }}
                            >
                              <span className="bg-slate-950/90 px-1 text-[9px] font-mono font-bold text-sky-300">
                                Need {metric.demandBricks}
                              </span>
                            </div>

                            {/* What-If Hover Dotted Brick Preview */}
                            {isHoveredGas && (
                              <div className="h-6 w-full rounded border-2 border-dashed border-amber-300 bg-amber-500/20 flex items-center justify-center text-[9px] font-mono font-bold text-amber-200 animate-pulse">
                                +🟠 €0.38?
                              </div>
                            )}

                            {/* Stacked Lego Generation Bricks */}
                            {bricks.map((b, bIdx) => {
                              // In Level 2/3 Afternoon, show the top brick shattered if cloud hit!
                              const isShattered =
                                vs.slotIndex === 2 &&
                                bIdx === bricks.length - 1 &&
                                ((learningLevel === 2 &&
                                  subStep === 'LIVE_DELIVERY' &&
                                  cloudShatteredBrick) ||
                                  (learningLevel === 3 &&
                                    subStep !== 'PLAN_DAY_AHEAD' &&
                                    !intradayHoleRepaired));

                              if (isShattered) {
                                return (
                                  <div
                                    key={b.id}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={() => {
                                      if (draggedIntraBrick) {
                                        handleRepairIntradayHole(
                                          draggedIntraBrick.label,
                                          draggedIntraBrick.costEur
                                        );
                                      }
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (learningLevel === 3 && subStep === 'INTRADAY_FIX') {
                                        handleRepairIntradayHole('🔋 Battery Brick', 60);
                                      }
                                    }}
                                    className="h-6 w-full rounded border-2 border-dashed border-rose-500 bg-rose-500/25 flex items-center justify-center text-[9px] font-mono font-extrabold text-rose-200 animate-pulse"
                                  >
                                    🚨 HOLE!
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={b.id}
                                  className={`h-6 w-full rounded border ${b.borderClass} ${b.colorClass} flex items-center justify-between px-1 text-[9px] font-mono font-bold shadow-sm transition-all`}
                                >
                                  <span>{b.icon}</span>
                                  <span>€{b.costEurMwh}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Interactive Lego Brick Palette for Active Bucket */}
                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-300">
                        Drop Lego Bricks into{' '}
                        <strong className="text-amber-300">
                          {VISUAL_SLOTS[selectedSlot].icon} {VISUAL_SLOTS[selectedSlot].name}
                        </strong>{' '}
                        Bucket:
                      </span>
                      <button
                        onClick={() => handleRemoveTopBrick(selectedSlot)}
                        className="text-[10px] font-mono text-slate-400 hover:text-rose-400 underline"
                      >
                        Remove Top Brick
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        onClick={() => handleAddBrickToBucket(selectedSlot, 'SOLAR')}
                        className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2 py-1.5 text-left hover:bg-emerald-500/25 transition-all"
                      >
                        <div className="text-xs font-bold text-emerald-300">🟢 +Solar</div>
                        <div className="text-[10px] font-mono text-emerald-200/80">
                          €0/MWh (Free)
                        </div>
                      </button>
                      <button
                        onClick={() => handleAddBrickToBucket(selectedSlot, 'WIND')}
                        className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2 py-1.5 text-left hover:bg-emerald-500/25 transition-all"
                      >
                        <div className="text-xs font-bold text-emerald-300">🟢 +Wind</div>
                        <div className="text-[10px] font-mono text-emerald-200/80">
                          €0/MWh (Free)
                        </div>
                      </button>
                      <button
                        onMouseEnter={() => setHoveredGasBrickSlot(selectedSlot)}
                        onMouseLeave={() => setHoveredGasBrickSlot(null)}
                        onClick={() => handleAddBrickToBucket(selectedSlot, 'GAS')}
                        className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-2 py-1.5 text-left hover:bg-amber-500/25 transition-all"
                      >
                        <div className="text-xs font-bold text-amber-300">🟠 +Gas Plant</div>
                        <div className="text-[10px] font-mono text-amber-200/80">
                          €110/MWh (Spikes!)
                        </div>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Metaphor 2: The Ghost Blueprint (Unlocked in Levels 2, 3, 4) */}
                {learningLevel >= 2 && (
                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>📐 Afternoon ☀️ Ghost Blueprint</span>
                        <span className="text-[10px] font-mono text-sky-400">
                          (Promised: 4 Bricks)
                        </span>
                      </span>
                      {intradayHoleRepaired ? (
                        <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                          100% BALANCED ✅
                        </span>
                      ) : cloudShatteredBrick ||
                        (learningLevel === 3 && subStep !== 'PLAN_DAY_AHEAD') ? (
                        <span className="rounded bg-rose-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300 animate-pulse">
                          1 BRICK SHORT! 🔴
                        </span>
                      ) : (
                        <span className="rounded bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                          LOCKED IN
                        </span>
                      )}
                    </div>

                    {/* 4-Slot Dashed Ghost Outline */}
                    <div className="grid grid-cols-4 gap-2">
                      {[0, 1, 2, 3].map((idx) => {
                        const isMissingHole =
                          idx === 3 &&
                          ((learningLevel === 2 &&
                            subStep === 'LIVE_DELIVERY' &&
                            cloudShatteredBrick &&
                            !producerGasRamped) ||
                            (learningLevel === 3 &&
                              subStep !== 'PLAN_DAY_AHEAD' &&
                              !intradayHoleRepaired));

                        const isRepairedSlot =
                          idx === 3 && (intradayHoleRepaired || producerGasRamped);

                        if (isMissingHole) {
                          return (
                            <div
                              key={idx}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={() => {
                                if (draggedIntraBrick) {
                                  handleRepairIntradayHole(
                                    draggedIntraBrick.label,
                                    draggedIntraBrick.costEur
                                  );
                                }
                              }}
                              onClick={() => {
                                if (learningLevel === 3 && subStep === 'INTRADAY_FIX') {
                                  handleRepairIntradayHole('🔋 Battery Brick', 60);
                                } else if (learningLevel === 2) {
                                  handleRampProducerGas();
                                }
                              }}
                              className="cursor-pointer h-12 rounded-lg border-2 border-dashed border-rose-500 bg-rose-500/20 p-1 flex flex-col items-center justify-center text-center animate-pulse hover:bg-rose-500/30"
                            >
                              <span className="text-[10px] font-extrabold text-rose-300">
                                🚨 HOLE
                              </span>
                              <span className="text-[9px] font-mono text-rose-200">
                                {learningLevel === 3 ? 'Drop €60 Here' : '-€300 Fine!'}
                              </span>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={idx}
                            className={`h-12 rounded-lg border-2 border-dashed p-1 flex flex-col items-center justify-center text-center ${
                              isRepairedSlot
                                ? 'border-emerald-400 bg-emerald-500/30 text-emerald-100'
                                : 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                            }`}
                          >
                            <span className="text-xs">
                              {isRepairedSlot ? '🔋 Fixed!' : idx === 3 ? '💨 Wind' : '☀️ Sun'}
                            </span>
                            <span className="text-[9px] font-mono">180 MW</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Physics Equation Note */}
              <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>Merit Order: Q_S(P) = Q_D(P)</span>
                <span>1 Brick = 180 MW</span>
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* COLUMN 2: ⚖️ CENTER STAGE (Seesaw, Intraday Swap, or Pipes)    */}
          {/* ============================================================== */}
          {(archetypeView === 'ALL_3' || archetypeView === 'GUARDIAN') && (
            <section
              className={`${
                archetypeView === 'ALL_3' ? 'lg:col-span-4' : ''
              } flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0B1220] p-4 relative overflow-hidden`}
            >
              {/* Floating Coin Popups for Center Stage */}
              {coinPopups
                .filter((c) => c.zone === 'SEESAW' || c.zone === 'PIPE')
                .map((c) => (
                  <div
                    key={c.id}
                    className="pointer-events-none absolute top-10 left-1/2 -translate-x-1/2 z-40 rounded-xl border border-emerald-400 bg-emerald-950/95 px-3 py-1.5 font-mono text-xs font-extrabold text-emerald-300 shadow-xl animate-bounce whitespace-nowrap"
                  >
                    {c.text}
                  </div>
                ))}

              <div className="space-y-3">
                {/* Stage Header */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 border border-sky-400/50 text-base">
                      ⚖️
                    </div>
                    <div>
                      <div className="text-[10px] font-mono font-bold uppercase text-sky-400">
                        PLAYER 3 · GRID GUARDIAN (TSO / DSO)
                      </div>
                      <h2 className="text-sm font-extrabold text-white">
                        {learningLevel === 1
                          ? 'Day-Ahead Price Bridge (1 Market Only)'
                          : learningLevel === 2
                          ? 'Giant 50.00 Hz Balance Seesaw'
                          : learningLevel === 3 && subStep === 'INTRADAY_FIX'
                          ? 'Intraday Conveyor Belt Swap Board'
                          : learningLevel === 4
                          ? 'Animated Power Pipes & GOPACS Magnet'
                          : 'Giant 50.00 Hz Balance Seesaw'}
                      </h2>
                    </div>
                  </div>
                  <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[10px] font-bold text-slate-300">
                    K_f = 1,000 MW/Hz
                  </span>
                </div>

                {/* ---------------------------------------------------------- */}
                {/* LEVEL 1 CENTER VIEW: Pure Day-Ahead Price Waterline Bridge */}
                {/* ---------------------------------------------------------- */}
                {learningLevel === 1 && (
                  <div className="space-y-3 py-1">
                    <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-center space-y-2">
                      <div className="text-xs font-mono uppercase font-bold text-emerald-300">
                        ☀️ Sunny Afternoon (12:00–18:00) · 100% Certain Forecast
                      </div>
                      <div className="text-3xl font-mono font-extrabold text-white">
                        € {slotMarketMetrics[selectedSlot].clearingEurKwh.toFixed(2)}{' '}
                        <span className="text-sm font-normal text-slate-300">/ kWh</span>
                      </div>
                      <p className="text-xs text-slate-300">
                        {selectedSlot === 2
                          ? '4 Green Solar & Wind Bricks fill the Afternoon bucket for €0 — making electricity nearly FREE!'
                          : selectedSlot === 3
                          ? 'The sun is gone in the Evening! Expensive Orange Gas Bricks (€0.45/kWh) set the price.'
                          : 'Moderate wind & gas bricks set a medium market price.'}
                      </p>
                    </div>

                    {/* Visual Cause & Effect Flow Diagram */}
                    <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3 space-y-2.5">
                      <div className="text-xs font-bold text-slate-300">
                        Live Cause &amp; Effect (Touch Anything to Test!):
                      </div>
                      <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs">
                        <span>🚗 Car in {VISUAL_SLOTS[applianceSlotMap.evSlot].name}</span>
                        <ArrowRight className="h-4 w-4 text-slate-500" />
                        <span
                          className={`font-mono font-bold ${
                            applianceSlotMap.evSlot === 2
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {applianceSlotMap.evSlot === 2
                            ? '+€8.00 Saved! 💰'
                            : '-€8.00 Evening Peak'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs">
                        <span>
                          🧺 Laundry in {VISUAL_SLOTS[applianceSlotMap.laundrySlot].name}
                        </span>
                        <ArrowRight className="h-4 w-4 text-slate-500" />
                        <span
                          className={`font-mono font-bold ${
                            applianceSlotMap.laundrySlot === 2
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {applianceSlotMap.laundrySlot === 2
                            ? '+€4.00 Saved! 💰'
                            : '-€3.50 Evening Peak'}
                        </span>
                      </div>
                    </div>

                    {/* Locked Future Markets Preview (Strictly One Market at a Time!) */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        onClick={() => onSelectLearningLevel(2)}
                        className="rounded-xl border border-slate-800/90 bg-slate-950/70 p-2.5 text-left hover:border-amber-400/50 transition-all group"
                      >
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 group-hover:text-amber-300">
                          <span>🔒 50 Hz Seesaw</span>
                          <Unlock className="h-3 w-3" />
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Unlocks in Level 2 (&quot;The Cloud Surprise&quot;)
                        </div>
                      </button>
                      <button
                        onClick={() => onSelectLearningLevel(3)}
                        className="rounded-xl border border-slate-800/90 bg-slate-950/70 p-2.5 text-left hover:border-orange-400/50 transition-all group"
                      >
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 group-hover:text-orange-300">
                          <span>🔒 Intraday Swap</span>
                          <Unlock className="h-3 w-3" />
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Unlocks in Level 3 (&quot;The Fix-It Shop&quot;)
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* ---------------------------------------------------------- */}
                {/* LEVEL 2 (AND LEVEL 3 LIVE): GIANT 50.00 Hz BALANCE SEESAW  */}
                {/* ---------------------------------------------------------- */}
                {(learningLevel === 2 ||
                  (learningLevel === 3 && subStep !== 'INTRADAY_FIX')) && (
                  <div className="space-y-3">
                    {/* Giant Seesaw Box */}
                    <div className="relative rounded-2xl border border-slate-800 bg-[#070B12] p-4 flex flex-col items-center justify-center min-h-[210px] overflow-hidden">
                      {/* Animated Energy Beam when player balances */}
                      {activeBeamSource && (
                        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                          <div className="h-2 w-full bg-gradient-to-r from-emerald-400 via-sky-300 to-amber-300 animate-ping" />
                        </div>
                      )}

                      {/* Top Target Readout */}
                      <div className="text-center mb-4">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          50.00 Hz NATIONAL TARGET (f_t = 50.00 + ΔP_sys / 1000)
                        </div>
                        <div
                          className={`text-2xl font-mono font-extrabold mt-0.5 ${
                            seesawPhysics.isBalanced
                              ? 'text-emerald-400'
                              : 'text-rose-400 animate-bounce'
                          }`}
                        >
                          {seesawPhysics.frequencyHz.toFixed(2)} Hz{' '}
                          {seesawPhysics.isShortage
                            ? '🔴 SHORTAGE!'
                            : seesawPhysics.isSurplus
                            ? '🟡 SURPLUS!'
                            : '🟢 BALANCED!'}
                        </div>
                      </div>

                      {/* The Tilting Seesaw Plank */}
                      <div
                        className="w-full max-w-[310px] transition-transform duration-500 ease-out"
                        style={{
                          transform: `rotate(${seesawPhysics.tiltDeg}deg)`,
                        }}
                      >
                        {/* Bricks sitting on Left (Supply) and Right (Demand) */}
                        <div className="flex items-end justify-between px-2 pb-1">
                          {/* Supply Side Bricks */}
                          <div className="flex items-center gap-1">
                            {Array.from({ length: seesawPhysics.supplyBricks }).map((_, i) => (
                              <div
                                key={i}
                                className="h-7 w-7 rounded border border-emerald-400 bg-emerald-500/35 flex items-center justify-center text-xs shadow"
                              >
                                🟢
                              </div>
                            ))}
                            {seesawPhysics.isShortage && (
                              <div className="h-7 w-10 rounded border-2 border-dashed border-rose-500 bg-rose-500/25 flex items-center justify-center text-[10px] font-mono font-bold text-rose-200 animate-pulse">
                                ❌⛈️
                              </div>
                            )}
                          </div>

                          {/* Demand Side Bricks */}
                          <div className="flex items-center gap-1">
                            {Array.from({ length: seesawPhysics.demandBricks }).map((_, i) => (
                              <div
                                key={i}
                                className="h-7 w-7 rounded border border-amber-400 bg-amber-500/35 flex items-center justify-center text-xs shadow"
                              >
                                🏠
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Plank Bar */}
                        <div
                          className={`h-3.5 w-full rounded-full shadow-lg border ${
                            seesawPhysics.isBalanced
                              ? 'border-emerald-400 bg-gradient-to-r from-emerald-500 via-sky-400 to-emerald-500'
                              : 'border-rose-400 bg-gradient-to-r from-amber-500 to-rose-600'
                          }`}
                        />
                      </div>

                      {/* Fulcrum Triangle */}
                      <div className="w-0 h-0 border-l-[18px] border-l-transparent border-r-[18px] border-r-transparent border-b-[24px] border-b-slate-600 -mt-0.5" />

                      {/* Flying Red Coins Warning when Tilted */}
                      {seesawPhysics.isShortage && (
                        <div className="mt-2 rounded-lg border border-rose-500/50 bg-rose-950/80 px-3 py-1 text-[11px] font-mono font-bold text-rose-200 animate-pulse">
                          💸 Producer 1 Brick Short (-180 MW)! Paying -€300 Imbalance Fine!
                        </div>
                      )}
                    </div>

                    {/* Interactive Balancing Controls (TSO, Producer, Household) */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-mono uppercase text-slate-400">
                        Click Any Emergency Action to Push Seesaw Back to 50.00 Hz:
                      </div>
                      <button
                        onClick={handleHouseholdPassiveBalance}
                        disabled={householdPassiveHelped}
                        className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-extrabold transition-all ${
                          householdPassiveHelped
                            ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                            : 'border-emerald-400 bg-emerald-500/20 text-white hover:bg-emerald-500/30 animate-pulse shadow-lg'
                        }`}
                      >
                        <span>🔋 HOUSEHOLD: Discharge Battery / Pause EV</span>
                        <span className="font-mono text-emerald-300">
                          {householdPassiveHelped ? 'EARNED +€300! ✅' : 'EARN +€300! 💰'}
                        </span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={handleRampProducerGas}
                          disabled={producerGasRamped}
                          className={`rounded-xl border px-2.5 py-2 text-left text-xs font-bold transition-all ${
                            producerGasRamped
                              ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                              : 'border-amber-400/70 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                          }`}
                        >
                          <div>🔥 PRODUCER: Ramp Gas</div>
                          <div className="text-[10px] font-mono text-amber-300">
                            +1 Brick (Save €200)
                          </div>
                        </button>

                        <button
                          onClick={handleFireTsoBackup}
                          disabled={tsoBackupFired}
                          className={`rounded-xl border px-2.5 py-2 text-left text-xs font-bold transition-all ${
                            tsoBackupFired
                              ? 'border-sky-500/40 bg-sky-950/30 text-sky-300'
                              : 'border-sky-400/70 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                          }`}
                        >
                          <div>🚀 TSO: Backup Turbine</div>
                          <div className="text-[10px] font-mono text-sky-300">
                            +1 Brick (aFRR Reserve)
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ---------------------------------------------------------- */}
                {/* LEVEL 3: INTRADAY CONVEYOR BELT / SWAP BOARD               */}
                {/* ---------------------------------------------------------- */}
                {learningLevel === 3 && subStep === 'INTRADAY_FIX' && (
                  <div className="space-y-3">
                    {/* Weather Radar Sweep Banner */}
                    <div className="rounded-xl border border-orange-500/50 bg-orange-950/40 p-3 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] font-mono font-bold uppercase text-orange-300">
                          📡 INTRADAY WEATHER RADAR ALERT (2 HOURS BEFORE DELIVERY)
                        </div>
                        <div className="text-xs font-bold text-white mt-0.5">
                          💨 Wind drops in Afternoon! 1 Brick Missing in Producer Blueprint!
                        </div>
                      </div>
                      <span className="rounded bg-rose-500/25 border border-rose-500/50 px-2 py-1 font-mono text-xs font-extrabold text-rose-300">
                        Unfixed Fine: -€300
                      </span>
                    </div>

                    {/* Draggable Spare Bricks on the Intraday Conveyor Belt */}
                    <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white">
                          🛒 Intraday Swap Board (Drag or Click Brick to Fill Hole):
                        </span>
                      </div>

                      <div className="space-y-2">
                        {[
                          {
                            id: 'intra-batt',
                            label: '🔋 CSP Battery Brick (180 MW)',
                            seller: 'Sympower VPP',
                            costEur: 60,
                            badge: 'BEST DEAL · SAVE €240!',
                            color: 'border-emerald-400 bg-emerald-500/20 text-emerald-100',
                          },
                          {
                            id: 'intra-gas',
                            label: '🟠 Standby Gas Brick (180 MW)',
                            seller: 'Rijnmond CCGT',
                            costEur: 80,
                            badge: 'FAST DISPATCH · SAVE €220',
                            color: 'border-amber-400 bg-amber-500/20 text-amber-100',
                          },
                          {
                            id: 'intra-ev',
                            label: '🚗 Smart Household EV Pause (180 MW)',
                            seller: '2,500 Homes Cluster',
                            costEur: 50,
                            badge: 'DEMAND FLEX · SAVE €250!',
                            color: 'border-sky-400 bg-sky-500/20 text-sky-100',
                          },
                        ].map((offer) => (
                          <div
                            key={offer.id}
                            draggable={!intradayHoleRepaired}
                            onDragStart={() =>
                              setDraggedIntraBrick({
                                id: offer.id,
                                label: offer.label,
                                costEur: offer.costEur,
                              })
                            }
                            onDragEnd={() => setDraggedIntraBrick(null)}
                            onClick={() => handleRepairIntradayHole(offer.label, offer.costEur)}
                            className={`cursor-pointer rounded-xl border p-2.5 transition-all flex items-center justify-between ${
                              intradayHoleRepaired
                                ? 'opacity-50 border-slate-800 bg-slate-900'
                                : `${offer.color} hover:scale-[1.01] shadow-md`
                            }`}
                          >
                            <div>
                              <div className="text-xs font-extrabold">{offer.label}</div>
                              <div className="text-[10px] font-mono opacity-80">
                                Seller: {offer.seller} · {offer.badge}
                              </div>
                            </div>
                            <div className="text-right font-mono">
                              <div className="text-sm font-extrabold">€ {offer.costEur}</div>
                              <div className="text-[10px] underline">
                                {intradayHoleRepaired ? 'Filled ✅' : 'Click / Drag →'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Sell Your Own Spare Flexibility Slider */}
                    <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-300">
                          🔋 Sell Your Spare Battery Brick on Swap Board:
                        </span>
                        <span className="font-mono font-bold text-emerald-400">
                          Ask Price: €{customSpareBrickPrice}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={35}
                          max={95}
                          step={5}
                          value={customSpareBrickPrice}
                          onChange={(e) => setCustomSpareBrickPrice(Number(e.target.value))}
                          className="flex-1 accent-emerald-400"
                        />
                        <button
                          onClick={() => {
                            sound.playGopacsMatch();
                            setPlayerPostedBrickSold(true);
                            triggerCoinPopup(
                              `+€ ${customSpareBrickPrice} Intraday Brick Sold! 💰`,
                              true,
                              'SEESAW'
                            );
                          }}
                          disabled={playerPostedBrickSold}
                          className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                          {playerPostedBrickSold
                            ? `Sold (+€${customSpareBrickPrice}) ✅`
                            : 'Post Brick'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ---------------------------------------------------------- */}
                {/* LEVEL 4: GLOWING POWER PIPES & TWO-ENDED GOPACS MAGNET     */}
                {/* ---------------------------------------------------------- */}
                {learningLevel === 4 && (
                  <div className="space-y-3">
                    {/* Animated Regional Power Pipes Visual Metaphor */}
                    <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white">
                          🔌 Physical Regional Power Pipes (Max 3 Bricks / Pipe)
                        </span>
                        <span className="font-mono text-[10px] text-amber-300">
                          ΔP_East + ΔP_West = 0 MW
                        </span>
                      </div>

                      {/* EAST POWER PIPE (Overloaded 5/3 Bricks until Blue Sponge attached!) */}
                      {(() => {
                        const eastBricks = spongeSnappedOnEast ? 3 : 5;
                        const isOverloaded = eastBricks > 3;
                        return (
                          <div
                            className={`rounded-xl border p-3 transition-all ${
                              isOverloaded
                                ? 'border-rose-500 bg-rose-950/35 animate-pulse shadow-[0_0_15px_rgba(244,63,94,0.35)]'
                                : 'border-emerald-500/60 bg-emerald-950/20'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>
                                {isOverloaded ? '🚨💨' : '✅'} East Pipe (Gelderland Solar &amp; EV)
                              </span>
                              <span
                                className={`font-mono ${
                                  isOverloaded ? 'text-rose-300' : 'text-emerald-300'
                                }`}
                              >
                                {eastBricks} / 3 BRICKS{' '}
                                {isOverloaded ? '(OVERLOAD!)' : '(SAFE)'}
                              </span>
                            </div>

                            {/* Visual Pipe Tube with Flowing Bricks */}
                            <div className="relative mt-2 h-8 w-full rounded-full border-2 border-slate-700 bg-slate-950 px-2 flex items-center justify-between overflow-hidden">
                              <div className="flex items-center gap-1 z-10">
                                {Array.from({ length: eastBricks }).map((_, i) => (
                                  <span
                                    key={i}
                                    className={`inline-block h-4 w-6 rounded text-[10px] font-mono font-bold flex items-center justify-center ${
                                      i >= 3
                                        ? 'bg-rose-500 text-white animate-bounce'
                                        : 'bg-emerald-500 text-slate-950'
                                    }`}
                                  >
                                    ⚡
                                  </span>
                                ))}
                              </div>

                              {/* DSO Golden Bounty Coin on the Shaking Pipe */}
                              {bountyAttachedOnEast && (
                                <button
                                  onClick={() => {
                                    if (gopacsRequests[0]) {
                                      onBoostGopacsBounty(gopacsRequests[0].id, 15);
                                    }
                                    triggerCoinPopup('🪙 DSO Bounty Boosted!', true, 'PIPE');
                                  }}
                                  className="z-10 rounded-full border border-amber-300 bg-amber-400 px-2 py-0.5 text-[10px] font-mono font-extrabold text-slate-950 shadow"
                                >
                                  🪙 +€50 Bounty
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      {/* WEST POWER PIPE (Calm 1/3 Bricks -> 3/3 Bricks when Orange Injector snapped!) */}
                      {(() => {
                        const westBricks = injectorSnappedOnWest ? 3 : 1;
                        return (
                          <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>🏙️ West Pipe (Randstad Uncongested Zone)</span>
                              <span className="font-mono text-sky-300">
                                {westBricks} / 3 BRICKS (SAFE)
                              </span>
                            </div>
                            <div className="relative mt-2 h-8 w-full rounded-full border-2 border-slate-700 bg-slate-950 px-2 flex items-center justify-between">
                              <div className="flex items-center gap-1">
                                {Array.from({ length: westBricks }).map((_, i) => (
                                  <span
                                    key={i}
                                    className="inline-block h-4 w-6 rounded bg-sky-400 text-[10px] font-mono font-bold text-slate-950 flex items-center justify-center"
                                  >
                                    ⚡
                                  </span>
                                ))}
                              </div>
                              <span className="text-[10px] font-mono text-slate-400">
                                Room for +2 Bricks
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Two-Ended GOPACS Magnet Tool */}
                    <div className="rounded-xl border border-sky-500/40 bg-sky-950/20 p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-white">
                          🧲 Two-Ended GOPACS Magnet Tool (Keep 50.00 Hz Flat!):
                        </span>
                        {gopacsPuzzleSolved && (
                          <span className="font-mono text-[11px] font-bold text-emerald-400">
                            +€50 CLAIMED! ✅
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={handleSnapBlueSpongeEast}
                          className={`rounded-xl border p-2.5 text-left transition-all ${
                            spongeSnappedOnEast
                              ? 'border-sky-400 bg-sky-500 text-slate-950 font-extrabold shadow-lg'
                              : 'border-sky-500/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                          }`}
                        >
                          <div className="text-xs font-bold">
                            🔵 1. Blue Sponge (East)
                          </div>
                          <div className="text-[10px] font-mono mt-0.5">
                            {spongeSnappedOnEast
                              ? 'Soaked -2 Bricks (3/3 OK) ✅'
                              : 'Soak up -2 Excess Bricks'}
                          </div>
                        </button>

                        <button
                          onClick={handleSnapOrangeInjectorWest}
                          className={`rounded-xl border p-2.5 text-left transition-all ${
                            injectorSnappedOnWest
                              ? 'border-amber-400 bg-amber-500 text-slate-950 font-extrabold shadow-lg'
                              : 'border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                          }`}
                        >
                          <div className="text-xs font-bold">
                            🟠 2. Orange Injector (West)
                          </div>
                          <div className="text-[10px] font-mono mt-0.5">
                            {injectorSnappedOnWest
                              ? 'Injected +2 Bricks (50Hz Flat) ✅'
                              : 'Inject +2 Bricks in West'}
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Physics Equation Note */}
              <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>Inertia: f_t = 50.00 + ΔP_sys / 1,000</span>
                <span>State: {tsoState.currentRegulationState > 0 ? '+1' : '-1'}</span>
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* COLUMN 3: 🏠 SMART HOUSEHOLD VIEW (Appliances, Fuse & Wallet)  */}
          {/* ============================================================== */}
          {(archetypeView === 'ALL_3' || archetypeView === 'HOUSEHOLD') && (
            <section
              className={`${
                archetypeView === 'ALL_3' ? 'lg:col-span-4' : ''
              } flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0B1220] p-4 relative overflow-hidden ${
                showLevel1GhostHand ? 'z-40 ring-4 ring-emerald-400 shadow-2xl' : ''
              }`}
            >
              {/* Floating Coin Popups for Household */}
              {coinPopups
                .filter((c) => c.zone === 'HOUSEHOLD')
                .map((c) => (
                  <div
                    key={c.id}
                    className={`pointer-events-none absolute top-10 left-4 z-50 rounded-xl border px-3 py-1.5 font-mono text-xs font-extrabold shadow-xl animate-bounce ${
                      c.positive
                        ? 'border-emerald-400 bg-emerald-950/95 text-emerald-300'
                        : 'border-rose-500 bg-rose-950/95 text-rose-300'
                    }`}
                  >
                    {c.text}
                  </div>
                ))}

              <div className="space-y-3">
                {/* Household Header & Spinning Coin Piggy Bank */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-base">
                      🏠
                    </div>
                    <div>
                      <div className="text-[10px] font-mono font-bold uppercase text-emerald-400">
                        PLAYER 1 · SMART HOUSEHOLD (×2,500)
                      </div>
                      <h2 className="text-sm font-extrabold text-white">
                        Drag Appliances to Cheapest Slot!
                      </h2>
                    </div>
                  </div>

                  {/* Piggy Bank Wallet Readout */}
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1 text-right font-mono">
                    <div className="text-[10px] text-emerald-300">WALLET IMPACT</div>
                    <div
                      className={`text-sm font-extrabold ${
                        householdSavingsEur >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {householdSavingsEur >= 0
                        ? `+€${householdSavingsEur.toFixed(2)} Saved! 💰`
                        : `-€${Math.abs(householdSavingsEur).toFixed(2)} Bill`}
                    </div>
                  </div>
                </div>

                {/* Level 4 Retail Contract Selector Pill (Fixed w/ Terugleverkosten vs Dynamic) */}
                {learningLevel === 4 && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#070B12] p-1.5 text-xs">
                    <span className="font-mono text-[11px] text-slate-400 px-1.5">
                      Dutch Contract:
                    </span>
                    <div className="flex gap-1">
                      <button
                        onClick={() => onSelectContract('DYNAMIC')}
                        className={`rounded-lg px-2.5 py-1 font-bold transition-colors ${
                          contractType === 'DYNAMIC'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        ⚡ Dynamic EPEX
                      </button>
                      <button
                        onClick={() => onSelectContract('FIXED')}
                        className={`rounded-lg px-2.5 py-1 font-bold transition-colors ${
                          contractType === 'FIXED'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        🔒 Fixed (Solar Fee)
                      </button>
                    </div>
                  </div>
                )}

                {/* 4 Time-of-Day Drop Columns for Household Appliances */}
                <div className="relative">
                  {/* Animated Translucent Ghost Hand in Level 1 */}
                  {showLevel1GhostHand && (
                    <div className="pointer-events-none absolute top-14 right-6 z-30 flex items-center gap-1 rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-extrabold text-slate-950 shadow-xl animate-bounce">
                      <span>👈👆 Drag 🚗 to ☀️ €0.02!</span>
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2">
                    {VISUAL_SLOTS.map((vs) => {
                      const metric = slotMarketMetrics[vs.slotIndex];
                      const hasEv = applianceSlotMap.evSlot === vs.slotIndex;
                      const hasLaundry = applianceSlotMap.laundrySlot === vs.slotIndex;
                      const hasHeatPump = applianceSlotMap.heatPumpSlots.includes(vs.slotIndex);
                      const isHoverTarget =
                        hoveredApplianceSlot?.targetSlot === vs.slotIndex;

                      return (
                        <div
                          key={vs.slotIndex}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (draggedAppliance) {
                              setHoveredApplianceSlot({
                                appliance: draggedAppliance,
                                targetSlot: vs.slotIndex,
                              });
                            }
                          }}
                          onDragLeave={() => setHoveredApplianceSlot(null)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setHoveredApplianceSlot(null);
                            if (draggedAppliance) {
                              handleMoveApplianceToSlot(draggedAppliance, vs.slotIndex);
                              setDraggedAppliance(null);
                            }
                          }}
                          onClick={() => {
                            // Allow 1-click moving EV to Afternoon in Level 1 or when clicked
                            if (applianceSlotMap.evSlot !== vs.slotIndex) {
                              handleMoveApplianceToSlot('EV', vs.slotIndex);
                            }
                          }}
                          className={`cursor-pointer rounded-xl border p-2 flex flex-col justify-between min-h-[185px] transition-all ${
                            isHoverTarget
                              ? 'border-2 border-dashed border-emerald-300 bg-emerald-500/20 scale-[1.02]'
                              : vs.slotIndex === 2 && showLevel1GhostHand
                              ? 'border-2 border-emerald-400 bg-emerald-500/20 shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                              : metric.isCheapGreen
                              ? 'border-emerald-500/40 bg-emerald-950/15 hover:border-emerald-400'
                              : metric.isExpensiveRed
                              ? 'border-rose-500/40 bg-rose-950/15 hover:border-rose-400'
                              : 'border-slate-800 bg-[#070B12] hover:border-slate-700'
                          }`}
                        >
                          {/* Top Slot Label & Price Tag */}
                          <div className="text-center border-b border-slate-800/80 pb-1.5">
                            <div className="text-xs font-bold text-white">
                              {vs.icon} {vs.name}
                            </div>
                            <div
                              className={`mt-1 rounded-md py-0.5 font-mono text-xs font-extrabold ${
                                metric.isCheapGreen
                                  ? 'bg-emerald-500 text-slate-950'
                                  : metric.isExpensiveRed
                                  ? 'bg-rose-500/30 text-rose-300 border border-rose-500/40'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              €{metric.clearingEurKwh.toFixed(2)}
                              {metric.isCheapGreen ? '!' : ''}
                            </div>
                          </div>

                          {/* Appliance Tokens Sitting in This Slot */}
                          <div className="my-2 flex flex-col gap-1.5 flex-1 justify-center">
                            {hasEv && (
                              <div
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  setDraggedAppliance('EV');
                                }}
                                onDragEnd={() => {
                                  setDraggedAppliance(null);
                                  setHoveredApplianceSlot(null);
                                }}
                                onMouseEnter={() =>
                                  setHoveredApplianceSlot({
                                    appliance: 'EV',
                                    targetSlot: vs.slotIndex === 3 ? 2 : 3,
                                  })
                                }
                                onMouseLeave={() => setHoveredApplianceSlot(null)}
                                className={`cursor-grab active:cursor-grabbing rounded-lg border px-2 py-1.5 text-center shadow-md transition-all ${
                                  vs.slotIndex === 3
                                    ? 'border-rose-400 bg-rose-500/30 text-white animate-pulse'
                                    : 'border-emerald-400 bg-emerald-500/30 text-white'
                                }`}
                              >
                                <div className="text-sm">🚗 EV</div>
                                <div className="text-[9px] font-mono font-bold">
                                  11 kW · Drag Me
                                </div>
                              </div>
                            )}

                            {hasLaundry && (
                              <div
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  setDraggedAppliance('LAUNDRY');
                                }}
                                onDragEnd={() => {
                                  setDraggedAppliance(null);
                                  setHoveredApplianceSlot(null);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nextSlot: VisualSlotIndex =
                                    vs.slotIndex === 2 ? 3 : 2;
                                  handleMoveApplianceToSlot('LAUNDRY', nextSlot);
                                }}
                                className={`cursor-grab active:cursor-grabbing rounded-lg border px-2 py-1 text-center shadow-sm transition-all ${
                                  vs.slotIndex === 3
                                    ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                                    : 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                                }`}
                              >
                                <div className="text-xs">🧺 Wash</div>
                                <div className="text-[9px] font-mono">3 kW</div>
                              </div>
                            )}

                            {hasHeatPump && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveApplianceToSlot('HEATPUMP', vs.slotIndex);
                                }}
                                className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-1.5 py-1 text-center text-[10px] font-mono text-sky-200 hover:bg-sky-500/25"
                              >
                                🌡️ Heat 4kW
                              </button>
                            )}

                            {/* Dotted What-If Preview Token when Hovering */}
                            {isHoverTarget && (
                              <div className="rounded-lg border-2 border-dashed border-emerald-300 bg-emerald-500/15 p-1.5 text-center text-[10px] font-mono font-bold text-emerald-200 animate-pulse">
                                Drop {hoveredApplianceSlot?.appliance === 'EV' ? '🚗' : '🧺'} Here
                              </div>
                            )}
                          </div>

                          {/* Quick Move Buttons at Bottom of Slot */}
                          <div className="pt-1 border-t border-slate-800/80 flex items-center justify-around text-[10px]">
                            {!hasEv && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveApplianceToSlot('EV', vs.slotIndex);
                                }}
                                title={`Move Electric Car 🚗 to ${vs.name}`}
                                className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300 hover:bg-emerald-500 hover:text-slate-950 font-bold"
                              >
                                +🚗
                              </button>
                            )}
                            {!hasLaundry && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveApplianceToSlot('LAUNDRY', vs.slotIndex);
                                }}
                                title={`Move Washing Machine 🧺 to ${vs.name}`}
                                className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300 hover:bg-emerald-500 hover:text-slate-950 font-bold"
                              >
                                +🧺
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live "What-If" Hover Preview & Main Fuse Bar (3×25A = 17.25 kW) */}
                <div
                  className={`rounded-xl border p-3 transition-all ${
                    hoverFusePreview?.willOverload
                      ? 'border-rose-500 bg-rose-950/40 animate-pulse'
                      : 'border-slate-800 bg-[#070B12]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300 flex items-center gap-1.5">
                      <span>⚡ House Main Fuse (3×25A Limit)</span>
                    </span>
                    <span
                      className={`font-mono font-extrabold ${
                        hoverFusePreview?.willOverload
                          ? 'text-rose-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {hoverFusePreview
                        ? `Preview: ${hoverFusePreview.projectedKw} / ${fuseLimitKw} kW (${hoverFusePreview.deltaEur})`
                        : `${Math.max(...hemsResults.map((r) => r.absLoadKw)).toFixed(1)} / ${fuseLimitKw} kW SAFE`}
                    </span>
                  </div>

                  {/* Fuse Progress Gauge */}
                  <div className="mt-1.5 h-3 w-full rounded-full bg-slate-900 overflow-hidden p-0.5 border border-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        hoverFusePreview?.willOverload
                          ? 'bg-rose-500'
                          : 'bg-gradient-to-r from-emerald-500 to-sky-400'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          (((hoverFusePreview?.projectedKw ??
                            Math.max(...hemsResults.map((r) => r.absLoadKw))) /
                            fuseLimitKw) *
                            100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Micro-to-Macro Scaling Equation Note */}
              <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>M_scale = 2,500 Homes</span>
                <span>11 kW EV = {householdKwToClusterMw(11)} MW Grid Load</span>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* ================================================================== */}
      {/* ROUND COMPLETE 3-STAR MODAL ("Aha!" Moment & Next Level Unlocker)  */}
      {/* ================================================================== */}
      {subStep === 'ROUND_COMPLETE' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-amber-400/60 bg-[#0B1220] p-6 text-center space-y-4 shadow-2xl">
            <div className="text-4xl tracking-widest">⭐⭐⭐</div>
            <div className="inline-block rounded-full bg-emerald-500/20 border border-emerald-400/50 px-3 py-1 font-mono text-xs font-extrabold text-emerald-300">
              {activeLevelMeta.badge} COMPLETE!
            </div>
            <h2 className="text-xl font-extrabold text-white">{activeLevelMeta.title}</h2>

            {/* The "Aha!" Moment Card */}
            <div className="rounded-xl border border-slate-800 bg-[#070B12] p-4 text-left space-y-2">
              <div className="text-xs font-mono uppercase font-bold text-amber-400 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" />
                <span>What You Just Mastered (&quot;Aha!&quot; Moment):</span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {learningLevel === 1 &&
                  'When solar & wind bricks fill the Afternoon bucket, the Merit Order clearing price drops to €0.02/kWh. Shifting your EV and Laundry out of the evening gas peak saved +€12.00 per home AND reduced national gas burn!'}
                {learningLevel === 2 &&
                  'Wait — that afternoon storm cloud shattered 1 Solar brick and tilted the 50.00 Hz Seesaw to 49.82 Hz, costing €300 in emergency imbalance fines! Isn’t there a way to fix your broken blueprint BEFORE live delivery starts?'}
                {learningLevel === 3 &&
                  'That’s why the Intraday Market exists! When the weather radar updated 2 hours before delivery, you bought a replacement €60 Battery Brick on the Swap Board to patch your Ghost Blueprint hole — saving €240 in TenneT imbalance fines!'}
                {learningLevel === 4 &&
                  'Even when electricity is cheap, physical cables have a maximum brick limit (Netcongestie). Using the Two-Ended GOPACS Magnet (-2 Bricks in congested East, +2 Bricks in calm West) cured the pipe overload while keeping the national 50.00 Hz Seesaw flat!'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                onClick={() => {
                  sound.playClick();
                  setSubStep('PLAN_DAY_AHEAD');
                }}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Replay {activeLevelMeta.badge}</span>
              </button>

              {learningLevel < 4 ? (
                <button
                  onClick={() => {
                    sound.playAuctionClear();
                    onSelectLearningLevel((learningLevel + 1) as LearningLevel);
                  }}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-400 px-6 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:brightness-110"
                >
                  <span>
                    Unlock Level {learningLevel + 1}:{' '}
                    {LEVEL_METADATA[(learningLevel + 1) as LearningLevel].title.split(' (')[0]} →
                  </span>
                </button>
              ) : (
                <button
                  onClick={onSwitchToProMode}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-amber-400 px-6 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:brightness-110"
                >
                  <span>Open Full 6-Role Pro Market Simulator →</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
