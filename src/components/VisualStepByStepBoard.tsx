import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Sliders,
  ArrowRight,
  Volume2,
  VolumeX,
  BookOpen,
  Globe,
  Sun,
  Moon,
  ShieldCheck,
  Users,
  UserCheck,
  HelpCircle,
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
import { householdKwToClusterMw, ROLE_DEFINITIONS } from '../engine/marketEngine';
import { FrequencyMovingWheel } from './FrequencyMovingWheel';
import { sound } from '../utils/sound';

export type LearningLevel = 1 | 2 | 3 | 4;
export type VisualSlotIndex = 0 | 1 | 2 | 3;

/**
 * Each market has its own dedicated page — never mix markets on the same page!
 */
export type MarketPageId =
  | 'MARKET_1_DAY_AHEAD'
  | 'MARKET_2_INTRADAY'
  | 'MARKET_3_CONGESTION'
  | 'MARKET_4_IMBALANCE_50HZ'
  | 'MARKET_5_SUMMARY';

interface VisualSlotMeta {
  slotIndex: VisualSlotIndex;
  blockIndices: [number, number];
  primaryBlockIndex: number;
  icon: string;
  name: string;
  timeRange: string;
}

export const VISUAL_SLOTS: VisualSlotMeta[] = [
  {
    slotIndex: 0,
    blockIndices: [0, 1],
    primaryBlockIndex: 1,
    icon: '🌙',
    name: 'Night',
    timeRange: '00–06',
  },
  {
    slotIndex: 1,
    blockIndices: [2, 3],
    primaryBlockIndex: 2,
    icon: '🌅',
    name: 'Morning',
    timeRange: '06–12',
  },
  {
    slotIndex: 2,
    blockIndices: [4, 5],
    primaryBlockIndex: 4,
    icon: '☀️',
    name: 'Afternoon',
    timeRange: '12–18',
  },
  {
    slotIndex: 3,
    blockIndices: [6, 7],
    primaryBlockIndex: 6,
    icon: '🌆',
    name: 'Evening',
    timeRange: '18–24',
  },
];

export interface BrickItem {
  id: string;
  type: 'SOLAR' | 'WIND' | 'GAS';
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
  isGameMaster: boolean;
  onToggleGameMaster: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenRoleGuide: () => void;
  onSwitchToProMode: () => void;
  onOpenCentralMonitor: () => void;
  onOpenGddModal: () => void;
  onReturnTitle: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}

export const VisualStepByStepBoard: React.FC<VisualStepByStepBoardProps> = ({
  learningLevel,
  onSelectLearningLevel,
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
  gopacsRequests,
  onSolveGopacsRequest,
  onBoostGopacsBounty,
  onUpdateTso,
  onUpdateBrp,
  selectedRole,
  onSelectRole,
  isGameMaster,
  onToggleGameMaster,
  theme,
  onToggleTheme,
  onOpenRoleGuide,
  onSwitchToProMode,
  onOpenCentralMonitor,
  onOpenGddModal,
  onReturnTitle,
  isMuted,
  onToggleMute,
}) => {
  // Dedicated Market Page State (1 Market Per Page — Never Mixed!)
  const [activeMarketPage, setActiveMarketPage] =
    useState<MarketPageId>('MARKET_1_DAY_AHEAD');

  // Game Master Exclusive View Mode ('PLAYER_ONLY' vs 'GM_ALL_SEATS')
  // Default is ALWAYS 'PLAYER_ONLY' so players only see their own clean tab!
  const [gmViewTab, setGmViewTab] = useState<'PLAYER_ONLY' | 'GM_ALL_SEATS'>(
    'PLAYER_ONLY'
  );

  useEffect(() => {
    if (!isGameMaster) {
      setGmViewTab('PLAYER_ONLY');
    }
  }, [isGameMaster]);

  // Selected 4-slot index (Default 2 = Sunny Afternoon)
  const [selectedSlot, setSelectedSlot] = useState<VisualSlotIndex>(2);

  // Producer Supply Bricks per 4 slots
  const [slotBuckets, setSlotBuckets] = useState<Record<VisualSlotIndex, BrickItem[]>>({
    0: [
      {
        id: 'n-wind-1',
        type: 'WIND',
        label: 'Wind',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '💨',
      },
      {
        id: 'n-wind-2',
        type: 'WIND',
        label: 'Wind',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '💨',
      },
      {
        id: 'n-gas-1',
        type: 'GAS',
        label: 'Gas',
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
        label: 'Wind',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '💨',
      },
      {
        id: 'm-sun-1',
        type: 'SOLAR',
        label: 'Sun',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '☀️',
      },
      {
        id: 'm-gas-1',
        type: 'GAS',
        label: 'Gas',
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
        label: 'Sun',
        costEurMwh: 0,
        costEurKwh: 0.0,
        colorClass: 'bg-emerald-500/35 text-emerald-100',
        borderClass: 'border-emerald-400',
        icon: '☀️',
      },
      {
        id: 'a-sun-2',
        type: 'SOLAR',
        label: 'Sun',
        costEurMwh: 0,
        costEurKwh: 0.0,
        colorClass: 'bg-emerald-500/35 text-emerald-100',
        borderClass: 'border-emerald-400',
        icon: '☀️',
      },
      {
        id: 'a-sun-3',
        type: 'SOLAR',
        label: 'Sun',
        costEurMwh: 0,
        costEurKwh: 0.0,
        colorClass: 'bg-emerald-500/35 text-emerald-100',
        borderClass: 'border-emerald-400',
        icon: '☀️',
      },
      {
        id: 'a-wind-1',
        type: 'WIND',
        label: 'Wind',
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
        label: 'Wind',
        costEurMwh: 0,
        costEurKwh: 0.02,
        colorClass: 'bg-emerald-500/30 text-emerald-200',
        borderClass: 'border-emerald-400',
        icon: '💨',
      },
      {
        id: 'e-gas-1',
        type: 'GAS',
        label: 'Gas',
        costEurMwh: 140,
        costEurKwh: 0.38,
        colorClass: 'bg-orange-500/35 text-orange-100',
        borderClass: 'border-orange-400',
        icon: '🔥',
      },
      {
        id: 'e-gas-2',
        type: 'GAS',
        label: 'Gas',
        costEurMwh: 165,
        costEurKwh: 0.45,
        colorClass: 'bg-rose-500/35 text-rose-100',
        borderClass: 'border-rose-400',
        icon: '🔥',
      },
      {
        id: 'e-gas-3',
        type: 'GAS',
        label: 'Peaker',
        costEurMwh: 190,
        costEurKwh: 0.48,
        colorClass: 'bg-rose-500/40 text-rose-100',
        borderClass: 'border-rose-400',
        icon: '🔥',
      },
    ],
  });

  // Market-Specific Interactive States
  const [intradayHoleRepaired, setIntradayHoleRepaired] = useState<boolean>(false);
  const [intradayRepairCostEur, setIntradayRepairCostEur] = useState<number>(0);
  const [customSpareBrickPrice, setCustomSpareBrickPrice] = useState<number>(60);
  const [playerPostedBrickSold, setPlayerPostedBrickSold] = useState<boolean>(false);

  // 50 Hz Wheel Interactive State
  const [manualSupplyBricks, setManualSupplyBricks] = useState<number>(3);
  const [manualDemandBricks, setManualDemandBricks] = useState<number>(4);
  const [tsoBackupFired, setTsoBackupFired] = useState<boolean>(false);
  const [producerGasRamped, setProducerGasRamped] = useState<boolean>(false);
  const [householdPassiveHelped, setHouseholdPassiveHelped] = useState<boolean>(false);

  // Congestion (GOPACS) Two-Ended Magnet State
  const [spongeSnappedOnEast, setSpongeSnappedOnEast] = useState<boolean>(false);
  const [injectorSnappedOnWest, setInjectorSnappedOnWest] = useState<boolean>(false);
  const [gopacsPuzzleSolved, setGopacsPuzzleSolved] = useState<boolean>(false);

  // Floating Coin Popups
  const [coinPopups, setCoinPopups] = useState<FloatingCoinPopup[]>([]);

  const triggerPopup = (text: string, positive: boolean) => {
    const id = `pop-${Date.now()}-${Math.random()}`;
    setCoinPopups((prev) => [...prev, { id, text, positive }]);
    setTimeout(() => {
      setCoinPopups((prev) => prev.filter((p) => p.id !== id));
    }, 2400);
  };

  // Reset level states when level changes
  useEffect(() => {
    setActiveMarketPage('MARKET_1_DAY_AHEAD');
    setIntradayHoleRepaired(false);
    setIntradayRepairCostEur(0);
    setPlayerPostedBrickSold(false);
    setTsoBackupFired(false);
    setProducerGasRamped(false);
    setHouseholdPassiveHelped(false);
    setManualSupplyBricks(learningLevel === 1 ? 4 : 3);
    setManualDemandBricks(4);
    setSpongeSnappedOnEast(false);
    setInjectorSnappedOnWest(false);
    setGopacsPuzzleSolved(false);

    if (learningLevel === 1) {
      onUpdateHemsBlock(1, { evMode: 'IDLE', laundryOn: false, heatPumpOn: true });
      onUpdateHemsBlock(4, { evMode: 'IDLE', laundryOn: false, heatPumpOn: true });
      onUpdateHemsBlock(6, { evMode: 'CHARGE_11KW', laundryOn: true, heatPumpOn: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learningLevel]);

  // Available Market Pages for the current Learning Level (Each Market on Its Own Page!)
  const availableMarketPages = useMemo(() => {
    const pages: {
      id: MarketPageId;
      stepNum: number;
      icon: string;
      shortTitle: string;
      fullTitle: string;
      unlocked: boolean;
      unlocksAtLevel: number;
    }[] = [
      {
        id: 'MARKET_1_DAY_AHEAD',
        stepNum: 1,
        icon: '☀️',
        shortTitle: '1. Day-Ahead',
        fullTitle: 'Day-Ahead Market (EPEX Price & Schedule)',
        unlocked: true,
        unlocksAtLevel: 1,
      },
      {
        id: 'MARKET_2_INTRADAY',
        stepNum: 2,
        icon: '🔄',
        shortTitle: '2. Intraday',
        fullTitle: 'Intraday Market (Fix Blueprint Holes)',
        unlocked: learningLevel >= 3,
        unlocksAtLevel: 3,
      },
      {
        id: 'MARKET_3_CONGESTION',
        stepNum: 3,
        icon: '🔌',
        shortTitle: '3. Congestion',
        fullTitle: 'Grid Congestion (Regional Pipes & GOPACS)',
        unlocked: learningLevel >= 4,
        unlocksAtLevel: 4,
      },
      {
        id: 'MARKET_4_IMBALANCE_50HZ',
        stepNum: 4,
        icon: '⚙️',
        shortTitle: '4. 50Hz Wheel',
        fullTitle: 'Live 50.00 Hz Imbalance Wheel',
        unlocked: learningLevel >= 2,
        unlocksAtLevel: 2,
      },
      {
        id: 'MARKET_5_SUMMARY',
        stepNum: 5,
        icon: '🏆',
        shortTitle: '5. Summary',
        fullTitle: 'Daily Score & Level Progression',
        unlocked: true,
        unlocksAtLevel: 1,
      },
    ];
    return pages;
  }, [learningLevel]);

  // Map 4 visual slots to household appliance positions
  const applianceSlotMap = useMemo(() => {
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

  // 4-Slot Market Clearing Prices & Demand Bricks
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
            (hasLaundry && vs.slotIndex === 3 ? 1 : 0)
        )
      );

      const gasCount = bricks.filter((b) => b.type === 'GAS').length;
      let clearingEurKwh = 0.02;
      let clearingEurMwh = 20;

      if (vs.slotIndex === 0) {
        clearingEurKwh = 0.25;
        clearingEurMwh = 65;
      } else if (vs.slotIndex === 1) {
        clearingEurKwh = 0.3;
        clearingEurMwh = 85;
      } else if (vs.slotIndex === 2) {
        clearingEurKwh = gasCount > 0 ? 0.18 : 0.02;
        clearingEurMwh = gasCount > 0 ? 110 : 15;
      } else {
        clearingEurKwh = hasEv ? 0.45 : 0.32;
        clearingEurMwh = hasEv ? 185 : 120;
      }

      if (contractType === 'FIXED' && learningLevel === 4) {
        clearingEurKwh = 0.32;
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
  }, [slotBuckets, applianceSlotMap, contractType, learningLevel]);

  // Move Household Appliance to Slot
  const handleMoveApplianceToSlot = (
    appliance: 'EV' | 'LAUNDRY' | 'HEATPUMP',
    targetSlot: VisualSlotIndex
  ) => {
    sound.playClick(660);
    const targetBlock = VISUAL_SLOTS[targetSlot].primaryBlockIndex;

    if (appliance === 'EV') {
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((bi) => {
        if (bi === targetBlock) {
          onUpdateHemsBlock(bi, { evMode: 'CHARGE_11KW' });
        } else if (hemsSchedule[bi]?.evMode === 'CHARGE_11KW') {
          onUpdateHemsBlock(bi, { evMode: 'IDLE' });
        }
      });
      if (targetSlot === 2) {
        sound.playAuctionClear();
        triggerPopup('🚗 EV in Sunny Afternoon: +€8.00 Saved!', true);
      } else if (targetSlot === 3) {
        triggerPopup('🚗 EV in Evening Peak: -€8.00 Cost!', false);
      }
    } else if (appliance === 'LAUNDRY') {
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((bi) => {
        onUpdateHemsBlock(bi, { laundryOn: bi === targetBlock });
      });
      if (targetSlot === 2) {
        sound.playGopacsMatch();
        triggerPopup('🧺 Laundry in Afternoon: +€4.00 Saved!', true);
      }
    } else if (appliance === 'HEATPUMP') {
      const curOn = hemsSchedule[targetBlock]?.heatPumpOn;
      onUpdateHemsBlock(targetBlock, { heatPumpOn: !curOn });
    }
  };

  // Add/Remove Producer Brick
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
            label: 'Sun',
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
            label: 'Wind',
            costEurMwh: 0,
            costEurKwh: 0.02,
            colorClass: 'bg-emerald-500/35 text-emerald-100',
            borderClass: 'border-emerald-400',
            icon: '💨',
          }
        : {
            id: `gas-${Date.now()}`,
            type: 'GAS',
            label: 'Gas',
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
      return { ...prev, [slotIdx]: cur.slice(0, -1) };
    });
  };

  // Physics-Accurate 50.00 Hz Wheel Computation
  // Exact Equation: f_t = 50.00 + (ΔP_sys / 1,000) where 1 Brick = 180 MW
  const wheelPhysics = useMemo(() => {
    const supplyBricks = Math.min(
      5,
      manualSupplyBricks +
        (intradayHoleRepaired ? 1 : 0) +
        (tsoBackupFired ? 1 : 0) +
        (producerGasRamped ? 1 : 0)
    );
    const demandBricks = Math.max(
      1,
      manualDemandBricks - (householdPassiveHelped ? 1 : 0)
    );
    const brickDiff = supplyBricks - demandBricks;
    const deltaPMw = brickDiff * 180;
    const K_f = 1000;
    const frequencyHz = Number(
      Math.max(49.45, Math.min(50.55, 50.0 + deltaPMw / K_f)).toFixed(2)
    );

    return {
      supplyBricks,
      demandBricks,
      brickDiff,
      deltaPMw,
      frequencyHz,
      isBalanced: brickDiff === 0,
    };
  }, [
    manualSupplyBricks,
    manualDemandBricks,
    intradayHoleRepaired,
    tsoBackupFired,
    producerGasRamped,
    householdPassiveHelped,
  ]);

  // Step to Next Unlocked Market Page
  const handleAdvanceNextMarketPage = () => {
    sound.playPhaseAdvance();
    const unlockedPages = availableMarketPages.filter((p) => p.unlocked);
    const curIdx = unlockedPages.findIndex((p) => p.id === activeMarketPage);
    if (curIdx >= 0 && curIdx < unlockedPages.length - 1) {
      setActiveMarketPage(unlockedPages[curIdx + 1].id);
    } else {
      setActiveMarketPage('MARKET_5_SUMMARY');
    }
  };

  const currentRoleDef =
    ROLE_DEFINITIONS.find((r) => r.id === selectedRole) || ROLE_DEFINITIONS[0];

  // Visual Micro-Badges
  const evChargedGoalMet =
    applianceSlotMap.evSlot === 2 ||
    applianceSlotMap.evSlot === 0 ||
    hemsResults.some((r) => r.evSocPct >= 80);
  const houseWarmGoalMet = hemsResults.every((r) => r.indoorTempC >= 19.0);
  const laundryGoalMet = hemsSchedule.some((s) => s.laundryOn);

  // Determine which Role Views to render:
  // - If Game Master & gmViewTab === 'GM_ALL_SEATS': render All Seats Overview
  // - Otherwise (Default Player Mode): render strictly ONLY the player's own role!
  const isAllSeatsGmView = isGameMaster && gmViewTab === 'GM_ALL_SEATS';

  const showHouseholdPanel =
    isAllSeatsGmView ||
    selectedRole === 'END_USER' ||
    selectedRole === 'SUPPLIER';
  const showProducerPanel =
    isAllSeatsGmView || selectedRole === 'BRP';
  const showGridOperatorPanel =
    isAllSeatsGmView ||
    selectedRole === 'TSO' ||
    selectedRole === 'DSO' ||
    selectedRole === 'CSP';

  return (
    <div className="touch-scroll min-h-dvh w-full flex flex-col bg-[#070B12] text-slate-100">
      {/* Floating Popups */}
      {coinPopups.map((p) => (
        <div
          key={p.id}
          className={`pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-xl border px-4 py-2 font-mono text-xs font-extrabold shadow-2xl animate-bounce ${
            p.positive
              ? 'border-emerald-400 bg-emerald-950/95 text-emerald-300'
              : 'border-rose-500 bg-rose-950/95 text-rose-300'
          }`}
        >
          {p.text}
        </div>
      ))}

      {/* ================================================================== */}
      {/* TOP BAR 1: BRAND, PLAYER ROLE TAB vs. GAME MASTER, THEME & GUIDES  */}
      {/* ================================================================== */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0B111E]/95 backdrop-blur px-4 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Left: Brand & Level Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onReturnTitle}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-white hover:border-amber-400 transition-colors"
            >
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              <span>Setup</span>
            </button>

            {/* 4-Level Pills */}
            <div className="flex items-center rounded-xl border border-slate-800 bg-[#070B12] p-1 gap-1">
              {([1, 2, 3, 4] as LearningLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => {
                    sound.playClick(520 + lvl * 40);
                    onSelectLearningLevel(lvl);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all ${
                    learningLevel === lvl
                      ? 'bg-sky-500 text-slate-950 font-extrabold shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Lv.{lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Center: Clear Distinction Between Player's Own Tab vs. Game Master Monitor */}
          <div className="flex items-center gap-2">
            {/* Player's Own Role Badge (Always Default!) */}
            <button
              onClick={() => setGmViewTab('PLAYER_ONLY')}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all ${
                gmViewTab === 'PLAYER_ONLY'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>My Tab: {currentRoleDef.title.split(' (')[0]}</span>
            </button>

            {/* Game Master Mode Toggle & Exclusive All-Seats Tab */}
            <button
              onClick={onToggleGameMaster}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                isGameMaster
                  ? 'border-amber-400 bg-amber-500 text-slate-950 font-extrabold'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{isGameMaster ? '👑 GM Active' : '👑 GM Lock'}</span>
            </button>

            {isGameMaster && (
              <button
                onClick={() =>
                  setGmViewTab((v) =>
                    v === 'GM_ALL_SEATS' ? 'PLAYER_ONLY' : 'GM_ALL_SEATS'
                  )
                }
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all ${
                  gmViewTab === 'GM_ALL_SEATS'
                    ? 'border-amber-400 bg-amber-500/25 text-amber-200 shadow'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5 text-amber-400" />
                <span>All-Seats Monitor (GM Only)</span>
              </button>
            )}
          </div>

          {/* Right: Role Guide, Theme Toggle (Light/Dark), Pro Desk & Audio */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={onOpenRoleGuide}
              className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-sky-300 hover:border-sky-400 transition-colors"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Roles Guide</span>
            </button>

            <button
              onClick={onToggleTheme}
              title="Switch between Light and Dark Theme"
              className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:border-amber-400 transition-colors"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Dark</span>
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Light</span>
                </>
              )}
            </button>

            <button
              onClick={onSwitchToProMode}
              title="Open Advanced 8-Block Pro Workspace"
              className="rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
            >
              <Sliders className="h-3.5 w-3.5 text-sky-400" />
            </button>

            <button
              onClick={onOpenCentralMonitor}
              title="Open World Map Monitor"
              className="rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
            >
              <Globe className="h-3.5 w-3.5 text-amber-400" />
            </button>

            <button
              onClick={onOpenGddModal}
              title="Physics & Math Equations"
              className="rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
            </button>

            <button
              onClick={onToggleMute}
              className="rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
              aria-label="Toggle audio"
            >
              {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Game Master Role Switcher Bar (Visible ONLY when Game Master is ON) */}
        {isGameMaster && (
          <div className="max-w-7xl mx-auto mt-2 pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[11px] font-bold text-amber-400">
              👑 GAME MASTER SEAT CONTROL (Assign or Inspect Any Role):
            </span>
            <div className="flex flex-wrap gap-1">
              {ROLE_DEFINITIONS.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    sound.playClick();
                    onSelectRole(r.id);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all ${
                    selectedRole === r.id
                      ? 'border-amber-400 bg-amber-500 text-slate-950'
                      : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  {r.title.split(' (')[0]}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* ================================================================== */}
      {/* TOP BAR 2: DEDICATED MARKET PAGES NAV (1 Market Per Page!)         */}
      {/* ================================================================== */}
      <nav className="border-b border-slate-800 bg-[#0F172A] px-4 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Separate Market Page Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            {availableMarketPages.map((mp) => {
              const isActive = activeMarketPage === mp.id;
              return (
                <button
                  key={mp.id}
                  onClick={() => {
                    sound.playClick();
                    if (!mp.unlocked) {
                      onSelectLearningLevel(mp.unlocksAtLevel as LearningLevel);
                    }
                    setActiveMarketPage(mp.id);
                  }}
                  className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-sky-400 bg-sky-500 text-slate-950 shadow-md'
                      : mp.unlocked
                      ? 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400/50'
                      : 'border-slate-800/80 bg-slate-950/50 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <span>{mp.icon}</span>
                  <span>{mp.shortTitle}</span>
                  {!mp.unlocked && (
                    <span className="ml-1 rounded bg-slate-800 px-1.5 py-0.2 font-mono text-[9px] text-slate-400">
                      Lv.{mp.unlocksAtLevel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Compact 50.00 Hz Moving Wheel Indicator + Next Market Page Button */}
          <div className="flex items-center gap-2.5 ml-auto">
            <FrequencyMovingWheel
              frequencyHz={wheelPhysics.frequencyHz}
              supplyBricks={wheelPhysics.supplyBricks}
              demandBricks={wheelPhysics.demandBricks}
              deltaPMw={wheelPhysics.deltaPMw}
              compact={true}
            />

            <button
              onClick={handleAdvanceNextMarketPage}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md hover:brightness-110 transition-all whitespace-nowrap"
            >
              <span>Next Market Page</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </nav>

      {/* ================================================================== */}
      {/* DEDICATED MARKET PAGE BODY (Touch-Scrollable, Visual, Minimal Text)*/}
      {/* ================================================================== */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* ================================================================ */}
        {/* PAGE 1: ☀️ DAY-AHEAD MARKET (Dedicated Page Only for Day-Ahead)   */}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_1_DAY_AHEAD' && (
          <div className="space-y-6">
            {/* Visual Day-Ahead Price Bar Chart Across the 4 Time Slots */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase text-emerald-400">
                    MARKET PAGE 1 · DAY-AHEAD AUCTION (EPEX MERIT ORDER: Q_S = Q_D)
                  </span>
                  <h2 className="text-lg font-extrabold text-white">
                    Hourly Price Chart &amp; 4 Time Slots
                  </h2>
                </div>
                {/* Micro Goal Badges */}
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span
                    className={`rounded-lg border px-2.5 py-1 font-bold ${
                      evChargedGoalMet
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    🚗 80% {evChargedGoalMet ? '✅' : ''}
                  </span>
                  <span
                    className={`rounded-lg border px-2.5 py-1 font-bold ${
                      houseWarmGoalMet
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    🌡️ 20°C {houseWarmGoalMet ? '✅' : ''}
                  </span>
                  <span
                    className={`rounded-lg border px-2.5 py-1 font-bold ${
                      laundryGoalMet
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    🧺 1/1 {laundryGoalMet ? '✅' : ''}
                  </span>
                </div>
              </div>

              {/* Interactive Visual Bar Chart of the 4 Time Slots */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {VISUAL_SLOTS.map((vs) => {
                  const metric = slotMarketMetrics[vs.slotIndex];
                  const isSel = selectedSlot === vs.slotIndex;
                  const barHeightPct = Math.max(
                    18,
                    Math.min(100, Math.round((metric.clearingEurKwh / 0.5) * 100))
                  );
                  return (
                    <div
                      key={vs.slotIndex}
                      onClick={() => setSelectedSlot(vs.slotIndex)}
                      className={`cursor-pointer rounded-2xl border p-3.5 transition-all flex flex-col justify-between ${
                        isSel
                          ? 'border-sky-400 bg-slate-900 shadow-lg'
                          : 'border-slate-800 bg-[#070B12] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-white">
                          {vs.icon} {vs.name}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {vs.timeRange}
                        </span>
                      </div>

                      {/* Visual Bar Illustration */}
                      <div className="my-3 h-24 w-full rounded-xl bg-slate-950 border border-slate-800/80 p-2 flex items-end justify-center relative">
                        <div
                          style={{ height: `${barHeightPct}%` }}
                          className={`w-full rounded-lg transition-all duration-300 flex items-center justify-center font-mono text-xs font-extrabold ${
                            metric.isCheapGreen
                              ? 'bg-emerald-500 text-slate-950'
                              : metric.isExpensiveRed
                              ? 'bg-rose-500 text-white'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          €{metric.clearingEurKwh.toFixed(2)}/kWh
                        </div>
                      </div>

                      <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                        <span>Supply: {metric.supplyBricks}🧱</span>
                        <span>Need: {metric.demandBricks}🧱</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Player-Specific Workspace on Day-Ahead Page */}
            <div
              className={`grid grid-cols-1 gap-6 ${
                isAllSeatsGmView ? 'lg:grid-cols-2' : ''
              }`}
            >
              {/* HOUSEHOLD / SUPPLIER PLAYER TAB */}
              {showHouseholdPanel && (
                <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">🏠</span>
                      <div>
                        <div className="text-[11px] font-mono font-bold uppercase text-emerald-400">
                          SMART HOUSEHOLD TAB (MY ASSETS)
                        </div>
                        <h3 className="text-base font-extrabold text-white">
                          Tap or Drag Appliances to the Green €0.02 Afternoon Slot
                        </h3>
                      </div>
                    </div>
                    {learningLevel === 4 && (
                      <div className="flex gap-1 rounded-xl border border-slate-800 bg-[#070B12] p-1 text-xs">
                        <button
                          onClick={() => onSelectContract('DYNAMIC')}
                          className={`rounded-lg px-2.5 py-1 font-bold ${
                            contractType === 'DYNAMIC'
                              ? 'bg-emerald-500 text-slate-950'
                              : 'text-slate-400'
                          }`}
                        >
                          Dynamic
                        </button>
                        <button
                          onClick={() => onSelectContract('FIXED')}
                          className={`rounded-lg px-2.5 py-1 font-bold ${
                            contractType === 'FIXED'
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-400'
                          }`}
                        >
                          Fixed
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 4 Visual Slot Columns for Appliances */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {VISUAL_SLOTS.map((vs) => {
                      const metric = slotMarketMetrics[vs.slotIndex];
                      const hasEv = applianceSlotMap.evSlot === vs.slotIndex;
                      const hasLaundry = applianceSlotMap.laundrySlot === vs.slotIndex;
                      const hasHeat = applianceSlotMap.heatPumpSlots.includes(
                        vs.slotIndex
                      );

                      return (
                        <div
                          key={vs.slotIndex}
                          onClick={() => handleMoveApplianceToSlot('EV', vs.slotIndex)}
                          className={`cursor-pointer rounded-2xl border p-3 flex flex-col justify-between min-h-[190px] transition-all ${
                            metric.isCheapGreen
                              ? 'border-emerald-500/50 bg-emerald-500/10'
                              : metric.isExpensiveRed
                              ? 'border-rose-500/40 bg-rose-500/10'
                              : 'border-slate-800 bg-[#070B12]'
                          }`}
                        >
                          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                            <span className="text-xs font-extrabold text-white">
                              {vs.icon} {vs.name}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-xs font-extrabold ${
                                metric.isCheapGreen
                                  ? 'bg-emerald-500 text-slate-950'
                                  : metric.isExpensiveRed
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-amber-400 text-slate-950'
                              }`}
                            >
                              €{metric.clearingEurKwh.toFixed(2)}
                            </span>
                          </div>

                          {/* Visual Appliance Cards Inside Slot */}
                          <div className="my-2 space-y-2 flex-1 flex flex-col justify-center">
                            {hasEv && (
                              <div className="rounded-xl border border-emerald-400 bg-emerald-500/25 p-2 text-center shadow">
                                <div className="text-lg">🚗</div>
                                <div className="text-xs font-extrabold text-white">
                                  EV 11 kW
                                </div>
                              </div>
                            )}
                            {hasLaundry && (
                              <div className="rounded-xl border border-sky-400 bg-sky-500/25 p-2 text-center shadow">
                                <div className="text-lg">🧺</div>
                                <div className="text-xs font-extrabold text-white">
                                  Laundry 3 kW
                                </div>
                              </div>
                            )}
                            {hasHeat && (
                              <div className="rounded-lg border border-amber-400/50 bg-amber-500/15 py-1 text-center text-[11px] font-bold text-amber-300">
                                🌡️ Heat Pump 4 kW
                              </div>
                            )}
                          </div>

                          {/* Quick Tap Buttons for Touch Screens */}
                          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-around gap-1">
                            {!hasEv && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveApplianceToSlot('EV', vs.slotIndex);
                                }}
                                className="flex-1 rounded-lg bg-slate-800 py-1 text-xs font-bold text-slate-200 hover:bg-emerald-500 hover:text-slate-950"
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
                                className="flex-1 rounded-lg bg-slate-800 py-1 text-xs font-bold text-slate-200 hover:bg-sky-400 hover:text-slate-950"
                              >
                                +🧺
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Visual Main Fuse Bar (17.25 kW Limit) */}
                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3.5">
                    <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                      <span>⚡ Main House Fuse Gauge (3×25A = 17.25 kW Max)</span>
                      <span className="font-mono text-emerald-400">
                        {Math.max(...hemsResults.map((r) => r.absLoadKw)).toFixed(1)} /{' '}
                        {fuseLimitKw} kW SAFE
                      </span>
                    </div>
                    <div className="h-3.5 w-full rounded-full bg-slate-900 overflow-hidden p-0.5 border border-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            (Math.max(...hemsResults.map((r) => r.absLoadKw)) /
                              fuseLimitKw) *
                              100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* PRODUCER / GRID OPERATOR TAB ON DAY-AHEAD PAGE */}
              {(showProducerPanel || (!showHouseholdPanel && showGridOperatorPanel)) && (
                <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">⚡</span>
                      <div>
                        <div className="text-[11px] font-mono font-bold uppercase text-amber-400">
                          POWER PRODUCER TAB (MERIT ORDER GLASS BUCKETS)
                        </div>
                        <h3 className="text-base font-extrabold text-white">
                          Stack Green €0 Solar/Wind Bricks Before Orange €110 Gas Bricks
                        </h3>
                      </div>
                    </div>
                  </div>

                  {/* 4 Glass Energy Buckets */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {VISUAL_SLOTS.map((vs) => {
                      const bricks = slotBuckets[vs.slotIndex] || [];
                      const metric = slotMarketMetrics[vs.slotIndex];
                      const isSel = selectedSlot === vs.slotIndex;

                      return (
                        <div
                          key={vs.slotIndex}
                          onClick={() => setSelectedSlot(vs.slotIndex)}
                          className={`cursor-pointer rounded-2xl border p-3 flex flex-col items-center transition-all ${
                            isSel
                              ? 'border-amber-400 bg-slate-900 shadow-lg'
                              : 'border-slate-800 bg-[#070B12]'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-white">
                            {vs.icon} {vs.name}
                          </div>
                          <div className="mt-1 font-mono text-xs font-bold text-emerald-400">
                            €{metric.clearingEurMwh}/MWh
                          </div>

                          {/* Glass Bucket */}
                          <div className="relative mt-2 h-40 w-full rounded-b-xl border-2 border-t-0 border-sky-400/50 bg-sky-950/20 p-2 flex flex-col-reverse justify-start gap-1.5 overflow-hidden">
                            <div
                              className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-dashed border-sky-300 flex justify-end pr-1"
                              style={{ bottom: `${Math.min(90, metric.demandBricks * 22)}%` }}
                            >
                              <span className="bg-slate-950 px-1 text-[9px] font-mono text-sky-300">
                                Need {metric.demandBricks}
                              </span>
                            </div>

                            {bricks.map((b) => (
                              <div
                                key={b.id}
                                className={`h-6 w-full rounded border ${b.borderClass} ${b.colorClass} flex items-center justify-between px-1.5 text-[10px] font-mono font-bold`}
                              >
                                <span>
                                  {b.icon} {b.label}
                                </span>
                                <span>€{b.costEurMwh}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Brick Controls */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    <button
                      onClick={() => handleAddBrickToBucket(selectedSlot, 'SOLAR')}
                      className="rounded-xl border border-emerald-500/50 bg-emerald-500/15 py-2.5 text-xs font-extrabold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      +☀️ Solar (€0)
                    </button>
                    <button
                      onClick={() => handleAddBrickToBucket(selectedSlot, 'WIND')}
                      className="rounded-xl border border-emerald-500/50 bg-emerald-500/15 py-2.5 text-xs font-extrabold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      +💨 Wind (€0)
                    </button>
                    <button
                      onClick={() => handleAddBrickToBucket(selectedSlot, 'GAS')}
                      className="rounded-xl border border-amber-500/50 bg-amber-500/15 py-2.5 text-xs font-extrabold text-amber-300 hover:bg-amber-500/25"
                    >
                      +🔥 Gas (€110)
                    </button>
                    <button
                      onClick={() => handleRemoveTopBrick(selectedSlot)}
                      className="rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-bold text-slate-300 hover:text-rose-400"
                    >
                      - Remove Top
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PAGE 2: 🔄 INTRADAY MARKET (Dedicated Page Only for Intraday)     */}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_2_INTRADAY' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-orange-500/40 bg-[#0B1220] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase text-orange-400">
                    MARKET PAGE 2 · INTRADAY FIX-IT SHOP (2 HOURS BEFORE DELIVERY)
                  </span>
                  <h2 className="text-lg font-extrabold text-white">
                    Weather Radar Update &amp; Ghost Blueprint Repair
                  </h2>
                </div>
                <span
                  className={`rounded-xl px-3 py-1 font-mono text-xs font-extrabold ${
                    intradayHoleRepaired
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/25 text-rose-300 border border-rose-500/50 animate-pulse'
                  }`}
                >
                  {intradayHoleRepaired
                    ? '✅ BLUEPRINT 100% BALANCED'
                    : '🚨 1 BRICK MISSING (-180 MW SHORTAGE)'}
                </span>
              </div>

              {/* Visual Ghost Blueprint Illustration (4 Slots) */}
              <div className="rounded-2xl border border-slate-800 bg-[#070B12] p-4 space-y-3">
                <div className="text-xs font-bold text-slate-300">
                  📐 Afternoon ☀️ Promised E-Program Blueprint (4 Bricks = 720 MW):
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[0, 1, 2, 3].map((idx) => {
                    const isHole = idx === 3 && !intradayHoleRepaired;
                    return (
                      <div
                        key={idx}
                        onClick={() => {
                          if (isHole) {
                            sound.playAuctionClear();
                            setIntradayHoleRepaired(true);
                            setIntradayRepairCostEur(60);
                            if (intradayOrders[0]) {
                              onFillIntradayOrder(intradayOrders[0].id);
                            }
                            triggerPopup(
                              '✅ Repaired Hole for €60 (Saved €240 in Imbalance Fines!)',
                              true
                            );
                          }
                        }}
                        className={`h-24 rounded-2xl border-2 border-dashed p-3 flex flex-col items-center justify-center text-center transition-all ${
                          isHole
                            ? 'cursor-pointer border-rose-500 bg-rose-500/20 text-rose-200 animate-pulse hover:bg-rose-500/30'
                            : 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                        }`}
                      >
                        <span className="text-2xl">
                          {isHole ? '🚨' : idx === 3 && intradayHoleRepaired ? '🔋' : '☀️'}
                        </span>
                        <span className="text-xs font-extrabold mt-1">
                          {isHole
                            ? 'MISSING BRICK (Tap to Fix!)'
                            : idx === 3 && intradayHoleRepaired
                            ? 'Repaired via Intraday!'
                            : 'Solid Solar Brick (180 MW)'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Visual Intraday Swap Board Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    id: 'intra-batt',
                    icon: '🔋',
                    title: 'CSP Battery Brick (180 MW)',
                    priceEur: 60,
                    savingsText: 'Saves €240 vs. €300 Fine!',
                  },
                  {
                    id: 'intra-gas',
                    icon: '🟠',
                    title: 'Standby Gas Brick (180 MW)',
                    priceEur: 80,
                    savingsText: 'Saves €220 vs. €300 Fine!',
                  },
                  {
                    id: 'intra-ev',
                    icon: '🚗',
                    title: 'Household EV Pause Brick (180 MW)',
                    priceEur: 50,
                    savingsText: 'Saves €250 vs. €300 Fine!',
                  },
                ].map((item) => (
                  <button
                    key={item.id}
                    disabled={intradayHoleRepaired}
                    onClick={() => {
                      sound.playAuctionClear();
                      setIntradayHoleRepaired(true);
                      setIntradayRepairCostEur(item.priceEur);
                      if (intradayOrders[0]) {
                        onFillIntradayOrder(intradayOrders[0].id);
                      }
                      triggerPopup(
                        `✅ Bought ${item.title} for €${item.priceEur} (Saved €${
                          300 - item.priceEur
                        }!)`,
                        true
                      );
                    }}
                    className={`rounded-2xl border p-4 text-left transition-all flex flex-col justify-between ${
                      intradayHoleRepaired
                        ? 'opacity-50 border-slate-800 bg-slate-900'
                        : 'border-emerald-400/60 bg-emerald-500/15 hover:bg-emerald-500/25 shadow-lg'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-2xl">{item.icon}</span>
                      <span className="rounded-lg bg-emerald-500 px-2.5 py-1 font-mono text-sm font-extrabold text-slate-950">
                        € {item.priceEur}
                      </span>
                    </div>
                    <div className="mt-3">
                      <div className="text-sm font-extrabold text-white">{item.title}</div>
                      <div className="text-xs font-mono text-emerald-300 mt-0.5">
                        {item.savingsText}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Sell Your Own Flexibility Slider */}
              <div className="rounded-2xl border border-slate-800 bg-[#070B12] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-extrabold text-white">
                    🔋 Sell Your Own Spare Battery/EV Brick on Intraday:
                  </div>
                  <div className="text-xs text-slate-400">
                    Set your price tag and earn instant cash from unbalanced traders
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={40}
                    max={95}
                    step={5}
                    value={customSpareBrickPrice}
                    onChange={(e) => setCustomSpareBrickPrice(Number(e.target.value))}
                    className="w-32 accent-emerald-400"
                  />
                  <span className="font-mono text-sm font-extrabold text-emerald-400">
                    €{customSpareBrickPrice}
                  </span>
                  <button
                    disabled={playerPostedBrickSold}
                    onClick={() => {
                      sound.playGopacsMatch();
                      setPlayerPostedBrickSold(true);
                      triggerPopup(
                        `💰 Sold Spare Brick on Intraday for +€${customSpareBrickPrice}!`,
                        true
                      );
                    }}
                    className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {playerPostedBrickSold ? 'Sold ✅' : 'Sell Brick'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PAGE 3: 🔌 GRID CONGESTION MARKET (Dedicated GOPACS Pipes Page)  */}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_3_CONGESTION' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-rose-500/40 bg-[#0B1220] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase text-rose-400">
                    MARKET PAGE 3 · REGIONAL GRID CONGESTION &amp; GOPACS (ΔP_East + ΔP_West = 0 MW)
                  </span>
                  <h2 className="text-lg font-extrabold text-white">
                    Physical Power Pipes &amp; Two-Ended GOPACS Magnet
                  </h2>
                </div>
                <span
                  className={`rounded-xl px-3 py-1 font-mono text-xs font-extrabold ${
                    gopacsPuzzleSolved
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/25 text-rose-300 border border-rose-500/50 animate-pulse'
                  }`}
                >
                  {gopacsPuzzleSolved
                    ? '✅ PIPES SAFE (3/3 BRICKS) & 50.00 Hz FLAT'
                    : '🚨 EAST PIPE OVERLOAD: 5 / 3 BRICKS!'}
                </span>
              </div>

              {/* Visual Pipe Gauges (East vs West) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* East Pipe Card */}
                {(() => {
                  const eastBricks = spongeSnappedOnEast ? 3 : 5;
                  const overloaded = eastBricks > 3;
                  return (
                    <div
                      className={`rounded-2xl border p-4 space-y-3 transition-all ${
                        overloaded
                          ? 'border-rose-500 bg-rose-950/30 shadow-lg'
                          : 'border-emerald-500/50 bg-emerald-950/20'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-white">
                          {overloaded ? '🚨💨' : '✅'} East Region Pipe (Gelderland)
                        </span>
                        <span className="font-mono text-xs font-extrabold text-amber-300">
                          {eastBricks} / 3 Bricks Max
                        </span>
                      </div>

                      {/* Pipe Illustration */}
                      <div className="h-12 w-full rounded-full border-2 border-slate-700 bg-slate-950 px-3 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {Array.from({ length: eastBricks }).map((_, i) => (
                            <div
                              key={i}
                              className={`h-6 w-8 rounded-md flex items-center justify-center text-xs font-bold ${
                                i >= 3
                                  ? 'bg-rose-500 text-white animate-bounce'
                                  : 'bg-emerald-500 text-slate-950'
                              }`}
                            >
                              ⚡
                            </div>
                          ))}
                        </div>
                        <button
                          onClick={() => {
                            if (gopacsRequests[0]) {
                              onBoostGopacsBounty(gopacsRequests[0].id, 15);
                            }
                            triggerPopup('🪙 DSO Bounty Boosted on East Pipe!', true);
                          }}
                          className="rounded-full bg-amber-400 px-2.5 py-1 font-mono text-[11px] font-extrabold text-slate-950 shadow"
                        >
                          🪙 +€50 Bounty
                        </button>
                      </div>

                      <button
                        onClick={() => {
                          sound.playClick(640);
                          const next = !spongeSnappedOnEast;
                          setSpongeSnappedOnEast(next);
                          if (next && injectorSnappedOnWest) {
                            setGopacsPuzzleSolved(true);
                            sound.playAuctionClear();
                            if (gopacsRequests[0]) {
                              onSolveGopacsRequest(gopacsRequests[0].id, 'NODE_WEST');
                            }
                            triggerPopup(
                              '🪙 +€50 GOPACS Bounty Claimed! 50.00 Hz Flat!',
                              true
                            );
                          } else {
                            setGopacsPuzzleSolved(false);
                          }
                        }}
                        className={`w-full rounded-xl py-2.5 text-xs font-extrabold transition-all ${
                          spongeSnappedOnEast
                            ? 'bg-sky-500 text-slate-950 shadow'
                            : 'border border-sky-400/60 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                        }`}
                      >
                        {spongeSnappedOnEast
                          ? '🔵 Blue Sponge Snapped (-2 Bricks Soaked) ✅'
                          : '🔵 Step 1: Snap Blue Sponge Here (-2 Excess Bricks)'}
                      </button>
                    </div>
                  );
                })()}

                {/* West Pipe Card */}
                {(() => {
                  const westBricks = injectorSnappedOnWest ? 3 : 1;
                  return (
                    <div className="rounded-2xl border border-slate-700 bg-[#070B12] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-white">
                          🏙️ West Region Pipe (Randstad Safe Zone)
                        </span>
                        <span className="font-mono text-xs font-extrabold text-sky-300">
                          {westBricks} / 3 Bricks Max
                        </span>
                      </div>

                      <div className="h-12 w-full rounded-full border-2 border-slate-700 bg-slate-950 px-3 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {Array.from({ length: westBricks }).map((_, i) => (
                            <div
                              key={i}
                              className="h-6 w-8 rounded-md bg-sky-400 text-slate-950 flex items-center justify-center text-xs font-bold"
                            >
                              ⚡
                            </div>
                          ))}
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">
                          Spare Capacity: +2 Bricks
                        </span>
                      </div>

                      <button
                        onClick={() => {
                          sound.playClick(700);
                          const next = !injectorSnappedOnWest;
                          setInjectorSnappedOnWest(next);
                          if (spongeSnappedOnEast && next) {
                            setGopacsPuzzleSolved(true);
                            sound.playAuctionClear();
                            if (gopacsRequests[0]) {
                              onSolveGopacsRequest(gopacsRequests[0].id, 'NODE_WEST');
                            }
                            triggerPopup(
                              '🪙 +€50 GOPACS Bounty Claimed! 50.00 Hz Flat!',
                              true
                            );
                          } else {
                            setGopacsPuzzleSolved(false);
                          }
                        }}
                        className={`w-full rounded-xl py-2.5 text-xs font-extrabold transition-all ${
                          injectorSnappedOnWest
                            ? 'bg-amber-500 text-slate-950 shadow'
                            : 'border border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                        }`}
                      >
                        {injectorSnappedOnWest
                          ? '🟠 Orange Injector Snapped (+2 Bricks Injected) ✅'
                          : '🟠 Step 2: Snap Orange Injector Here (+2 Counter-Bricks)'}
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PAGE 4: ⚙️ 50.00 Hz IMBALANCE WHEEL (Dedicated Moving Wheel Page)*/}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_4_IMBALANCE_50HZ' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 7 Cols: Giant Animated 50.00 Hz Moving Flywheel */}
              <div className="lg:col-span-7">
                <FrequencyMovingWheel
                  frequencyHz={wheelPhysics.frequencyHz}
                  supplyBricks={wheelPhysics.supplyBricks}
                  demandBricks={wheelPhysics.demandBricks}
                  deltaPMw={wheelPhysics.deltaPMw}
                  compact={false}
                />
              </div>

              {/* Right 5 Cols: Interactive Wheel Balancing & Test Controls */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0B1220] p-5 space-y-4">
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase text-sky-400">
                    MARKET PAGE 4 · REAL-TIME 50.00 Hz BALANCING
                  </span>
                  <h2 className="text-base font-extrabold text-white mt-0.5">
                    Balance Supply &amp; Demand to Center the 50.00 Hz Wheel
                  </h2>
                </div>

                {/* Role-Specific 1-Click Balancing Actions */}
                <div className="space-y-2.5">
                  <button
                    onClick={() => {
                      sound.playAuctionClear();
                      setHouseholdPassiveHelped(true);
                      onUpdateHemsBlock(4, { batteryMode: 'DISCHARGE', evMode: 'IDLE' });
                      triggerPopup(
                        '🔋 Home Battery Discharged! Earned +€300 & Centered 50.00 Hz Wheel!',
                        true
                      );
                    }}
                    disabled={householdPassiveHelped}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all flex items-center justify-between ${
                      householdPassiveHelped
                        ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                        : 'border-emerald-400 bg-emerald-500/20 text-white hover:bg-emerald-500/30 shadow-lg'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">
                        🔋 Household: Discharge Home Battery
                      </div>
                      <div className="text-[11px] font-mono text-emerald-300">
                        Reduces Demand by -1 Brick (+180 MW relief)
                      </div>
                    </div>
                    <span className="rounded-lg bg-emerald-400 px-2.5 py-1 font-mono text-xs font-extrabold text-slate-950">
                      {householdPassiveHelped ? 'Done ✅' : '+€300'}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      sound.playGopacsMatch();
                      setProducerGasRamped(true);
                      onUpdateBrp({ liveOverrideMw: 180 });
                      triggerPopup('🔥 Producer Gas Ramped (+1 Supply Brick)!', true);
                    }}
                    disabled={producerGasRamped}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all flex items-center justify-between ${
                      producerGasRamped
                        ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                        : 'border-amber-400/70 bg-amber-500/15 text-white hover:bg-amber-500/25'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">
                        🔥 Producer: Ramp Up Fast Gas Turbine
                      </div>
                      <div className="text-[11px] font-mono text-amber-300">
                        Adds +1 Supply Brick (+180 MW generation)
                      </div>
                    </div>
                    <span className="rounded-lg bg-amber-400 px-2.5 py-1 font-mono text-xs font-extrabold text-slate-950">
                      {producerGasRamped ? 'Done ✅' : '+1 Brick'}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      sound.playGopacsMatch();
                      setTsoBackupFired(true);
                      onUpdateTso({ manualMfrrdaActivatedMw: 180, systemFrequencyHz: 50.0 });
                      triggerPopup('🚀 TSO Emergency Reserve Fired! 50.00 Hz Restored!', true);
                    }}
                    disabled={tsoBackupFired}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all flex items-center justify-between ${
                      tsoBackupFired
                        ? 'border-sky-500/40 bg-sky-950/30 text-sky-300'
                        : 'border-sky-400/70 bg-sky-500/15 text-white hover:bg-sky-500/25'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">
                        🚀 TSO: Activate aFRR Backup Reserve
                      </div>
                      <div className="text-[11px] font-mono text-sky-300">
                        Injects +180 MW emergency reserve power
                      </div>
                    </div>
                    <span className="rounded-lg bg-sky-400 px-2.5 py-1 font-mono text-xs font-extrabold text-slate-950">
                      {tsoBackupFired ? 'Fired ✅' : 'Fire 🚀'}
                    </span>
                  </button>
                </div>

                {/* Interactive Sandbox Sliders to Test Wheel Deflection (< 50 Hz & > 50 Hz) */}
                <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-slate-300">
                    🎛️ Test Moving Wheel Deflection (Supply vs. Demand):
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => {
                        sound.playClick();
                        setManualSupplyBricks(2);
                        setManualDemandBricks(4);
                        setTsoBackupFired(false);
                        setProducerGasRamped(false);
                        setHouseholdPassiveHelped(false);
                      }}
                      className="rounded-lg border border-rose-500/50 bg-rose-500/15 py-2 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25"
                    >
                      Demand &gt; Supply
                    </button>
                    <button
                      onClick={() => {
                        sound.playClick();
                        setManualSupplyBricks(4);
                        setManualDemandBricks(4);
                        setTsoBackupFired(false);
                        setProducerGasRamped(false);
                        setHouseholdPassiveHelped(false);
                      }}
                      className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 py-2 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      50.00 Hz Balance
                    </button>
                    <button
                      onClick={() => {
                        sound.playClick();
                        setManualSupplyBricks(5);
                        setManualDemandBricks(3);
                        setTsoBackupFired(false);
                        setProducerGasRamped(false);
                        setHouseholdPassiveHelped(false);
                      }}
                      className="rounded-lg border border-amber-500/50 bg-amber-500/15 py-2 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
                    >
                      Supply &gt; Demand
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* PAGE 5: 🏆 DAILY SCORE & VISUAL LEVEL SUMMARY                    */}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_5_SUMMARY' && (
          <div className="max-w-2xl mx-auto rounded-2xl border border-amber-400/50 bg-[#0B1220] p-6 text-center space-y-5 shadow-2xl">
            <div className="text-4xl tracking-widest">⭐⭐⭐</div>
            <h2 className="text-2xl font-extrabold text-white">
              Level {learningLevel} Complete!
            </h2>

            {/* Visual KPI Summary Cards */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3">
                <div className="text-xl">☀️</div>
                <div className="text-xs font-bold text-slate-400 mt-1">Day-Ahead</div>
                <div className="text-sm font-mono font-extrabold text-emerald-400">
                  {applianceSlotMap.evSlot === 2 ? '+€12 Saved' : 'Cleared'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3">
                <div className="text-xl">⚙️</div>
                <div className="text-xs font-bold text-slate-400 mt-1">50Hz Wheel</div>
                <div className="text-sm font-mono font-extrabold text-sky-400">
                  {wheelPhysics.frequencyHz.toFixed(2)} Hz
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3">
                <div className="text-xl">🔌</div>
                <div className="text-xs font-bold text-slate-400 mt-1">Grid Pipes</div>
                <div className="text-sm font-mono font-extrabold text-amber-400">
                  {gopacsPuzzleSolved || learningLevel < 4 ? '100% Safe' : 'Active'}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                onClick={() => {
                  sound.playClick();
                  setActiveMarketPage('MARKET_1_DAY_AHEAD');
                }}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Replay Level {learningLevel}</span>
              </button>

              {learningLevel < 4 ? (
                <button
                  onClick={() => {
                    sound.playAuctionClear();
                    onSelectLearningLevel((learningLevel + 1) as LearningLevel);
                  }}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-400 px-6 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:brightness-110"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Unlock Level {learningLevel + 1} →</span>
                </button>
              ) : (
                <button
                  onClick={onSwitchToProMode}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-amber-400 px-6 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:brightness-110"
                >
                  <span>Open Full 6-Role Pro Simulator →</span>
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
