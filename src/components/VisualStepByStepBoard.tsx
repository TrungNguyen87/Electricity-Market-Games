import React, { useState, useEffect, useMemo } from 'react';
import {
  RotateCcw,
  Sparkles,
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
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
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
import { ROLE_DEFINITIONS } from '../engine/marketEngine';
import { FrequencyMovingWheel } from './FrequencyMovingWheel';
import { sound } from '../utils/sound';

export type LearningLevel = 1 | 2 | 3 | 4;
export type VisualSlotIndex = 0 | 1 | 2 | 3;

/**
 * Correct Progressive Challenge Order matching Learning Levels 1 -> 2 -> 3 -> 4:
 * - Challenge 1 (Lv.1): Day-Ahead Market (EPEX Spot Merit Order & 17.25 kW Cap)
 * - Challenge 2 (Lv.2): 50.00 Hz Imbalance Wheel (Real-Time Cloud Shock & Grid Collapse)
 * - Challenge 3 (Lv.3): Intraday Market (2-Hour Forecast Fix & Swap Board)
 * - Challenge 4 (Lv.4): Grid Congestion (Regional Pipes & GOPACS Balanced Magnet)
 * - Challenge 5 (All):  Daily Settlement, Money Saved & Cross-Party Consequences
 */
export type MarketPageId =
  | 'MARKET_1_DAY_AHEAD'
  | 'MARKET_2_IMBALANCE_50HZ'
  | 'MARKET_3_INTRADAY'
  | 'MARKET_4_CONGESTION'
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

interface ActionConsequenceEvent {
  id: string;
  actorRole: PlayerRole;
  actionSummary: string;
  moneyImpactText: string;
  physicalImpactText: string;
  crossPartyConsequence: string;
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

const ROLE_META: Record<
  PlayerRole,
  {
    icon: string;
    shortName: string;
    fullName: string;
    dutchName: string;
    badgeBg: string;
    unitScaleText: string;
  }
> = {
  END_USER: {
    icon: '🏠',
    shortName: 'Consumer (Home)',
    fullName: 'End-User Consumer (Smart Home ×2,500)',
    dutchName: 'Consument / Prosumer',
    badgeBg: 'border-emerald-400 bg-emerald-500/20 text-emerald-300',
    unitScaleText: '17.25 kW House Cap · ×2,500 Homes = Regional MW',
  },
  SUPPLIER: {
    icon: '🏷️',
    shortName: 'Supplier (Retail)',
    fullName: 'Energy Supplier (Retail Tariffs & Hedging)',
    dutchName: 'Energieleverancier',
    badgeBg: 'border-violet-400 bg-violet-500/20 text-violet-300',
    unitScaleText: '2,500 Household Contracts · Retail vs EPEX Spread',
  },
  BRP: {
    icon: '⚡',
    shortName: 'BRP (Producer)',
    fullName: 'Balance Responsible Party (Power Producer)',
    dutchName: 'Programmaverantwoordelijke (PV)',
    badgeBg: 'border-amber-400 bg-amber-500/20 text-amber-300',
    unitScaleText: '1 Brick = 180 MW · E-Program Must Match Delivery',
  },
  TSO: {
    icon: '⚖️',
    shortName: 'TSO (50Hz Grid)',
    fullName: 'Transmission System Operator (TenneT 50.00 Hz)',
    dutchName: 'Landelijke Netbeheerder (380 kV)',
    badgeBg: 'border-sky-400 bg-sky-500/20 text-sky-300',
    unitScaleText: 'f_t = 50.00 + ΔP_sys / 1,000 · Keep 49.90–50.10 Hz',
  },
  DSO: {
    icon: '🔌',
    shortName: 'DSO (Local Pipes)',
    fullName: 'Distribution System Operator (Regional Cables)',
    dutchName: 'Regionale Netbeheerder (Liander / Enexis)',
    badgeBg: 'border-rose-400 bg-rose-500/20 text-rose-300',
    unitScaleText: '3 Bricks (540 MW) Max per Regional Cable',
  },
  CSP: {
    icon: '🧲',
    shortName: 'CSP (Aggregator)',
    fullName: 'Congestion Service Provider (Flex VPP)',
    dutchName: 'Flexibiliteitsaggregator (GOPACS)',
    badgeBg: 'border-teal-400 bg-teal-500/20 text-teal-300',
    unitScaleText: 'Balanced Redispatch: ΔP_East + ΔP_West = 0 MW',
  },
};

const LEVEL_BANNER_INFO: Record<
  LearningLevel,
  {
    badge: string;
    title: string;
    newMechanic: string;
    consequenceLesson: string;
  }
> = {
  1: {
    badge: '🟢 LEVEL 1 · STARTER',
    title: 'Day-Ahead Market & Physical 17.25 kW House Limit',
    newMechanic: '100% Certain Sunny Weather · 4 Time Slots · Merit Order Pricing (€0.02 vs €0.45/kWh)',
    consequenceLesson:
      'Learn how shifting appliances to sunny afternoon saves € money—and why piling >17.25 kW into one slot throttles your EV charging speed!',
  },
  2: {
    badge: '🟡 LEVEL 2 · STANDARD',
    title: '+ Challenge 2: 50.00 Hz Imbalance Wheel & Grid Collapse Risk',
    newMechanic: 'Sudden Afternoon Cloud Wipes Out -180 MW (1 Solar Brick) in Real Time!',
    consequenceLesson:
      'Demand exceeds Supply, spinning the 50.00 Hz Wheel LEFT (49.82 Hz). If TSO/BRP/Consumers do not rebalance before the 15s timer expires, the entire grid collapses!',
  },
  3: {
    badge: '🟠 LEVEL 3 · TRADER',
    title: '+ Challenge 3: Intraday Fix-It Market (2 Hours Before Delivery)',
    newMechanic: 'Weather Radar Updates 2 Hours Early · Trade on the Intraday Swap Board (€60/Brick)',
    consequenceLesson:
      'Fixing a -180 MW forecast hole 2 hours early in Intraday costs €60/MWh instead of a €300/MWh real-time Imbalance fine—saving +€43,200 and protecting TSOs 50 Hz wheel!',
  },
  4: {
    badge: '🔴 LEVEL 4 · MASTER',
    title: '+ Challenge 4: Regional Grid Congestion & GOPACS Balanced Magnet',
    newMechanic: 'Cheap €0.02 Afternoon Power Overloads East Region Cable (5 / 3 Bricks = 167% Load)!',
    consequenceLesson:
      'DSO, CSP, and Consumers must coordinate a balanced GOPACS redispatch (-2 Bricks East / +2 Bricks West) so East transformer does not explode while keeping TSO at 50.00 Hz!',
  },
};

export const VisualStepByStepBoard: React.FC<VisualStepByStepBoardProps> = ({
  learningLevel,
  onSelectLearningLevel,
  contractType,
  onSelectContract,
  hemsSchedule,
  onUpdateHemsBlock,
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
  // Active Market Challenge Page
  const [activeMarketPage, setActiveMarketPage] =
    useState<MarketPageId>('MARKET_1_DAY_AHEAD');

  // Game Master View Tab ('PLAYER_ONLY' vs 'GM_ALL_SEATS')
  const [gmViewTab, setGmViewTab] = useState<'PLAYER_ONLY' | 'GM_ALL_SEATS'>(
    'PLAYER_ONLY'
  );

  useEffect(() => {
    if (!isGameMaster) {
      setGmViewTab('PLAYER_ONLY');
    }
  }, [isGameMaster]);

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

  // Role-specific interactive states across the 6 Roles
  // 1. END_USER Battery Charge/Discharge Slot
  const [batteryChargeSlot, setBatteryChargeSlot] = useState<VisualSlotIndex | null>(null);
  // 2. SUPPLIER Tariff & Smart Rebate Controls
  const [supplierFixedRateEurKwh, setSupplierFixedRateEurKwh] = useState<number>(0.32);
  const [supplierSmartShiftBonusEur, setSupplierSmartShiftBonusEur] = useState<number>(0);
  const [supplierDayAheadHedgePct, setSupplierDayAheadHedgePct] = useState<number>(70);
  // 3. TSO Reserve & Grid Collapse State
  const [tsoStandbyReserveMw, setTsoStandbyReserveMw] = useState<number>(180);
  const [tsoBackupFired, setTsoBackupFired] = useState<boolean>(false);
  const [producerGasRamped, setProducerGasRamped] = useState<boolean>(false);
  const [householdPassiveHelped, setHouseholdPassiveHelped] = useState<boolean>(false);
  const [cspImbalanceDispatched, setCspImbalanceDispatched] = useState<boolean>(false);
  const [manualSupplyBricks, setManualSupplyBricks] = useState<number>(3);
  const [manualDemandBricks, setManualDemandBricks] = useState<number>(4);
  const [collapseCountdownSec, setCollapseCountdownSec] = useState<number | null>(null);
  const [isGridCollapsed, setIsGridCollapsed] = useState<boolean>(false);

  // 4. Intraday Market State
  const [intradayHoleRepaired, setIntradayHoleRepaired] = useState<boolean>(false);
  const [intradayRepairCostEurMwh, setIntradayRepairCostEurMwh] = useState<number>(0);
  const [customSpareBrickPrice, setCustomSpareBrickPrice] = useState<number>(60);
  const [playerPostedBrickSold, setPlayerPostedBrickSold] = useState<boolean>(false);

  // 5. DSO & CSP Congestion (GOPACS) State
  const [dsoGopacsBountyEurMwh, setDsoGopacsBountyEurMwh] = useState<number>(50);
  const [dsoCbcCapActive, setDsoCbcCapActive] = useState<boolean>(false);
  const [spongeSnappedOnEast, setSpongeSnappedOnEast] = useState<boolean>(false);
  const [injectorSnappedOnWest, setInjectorSnappedOnWest] = useState<boolean>(false);
  const [gopacsPuzzleSolved, setGopacsPuzzleSolved] = useState<boolean>(false);

  // Live Action -> Consequence & Cross-Party Impact Feed
  const [lastConsequence, setLastConsequence] = useState<ActionConsequenceEvent>({
    id: 'init-conseq',
    actorRole: selectedRole,
    actionSummary: 'Evening Peak Alert: EV (11 kW) + Laundry (2.5 kW) + Heat Pump (3.5 kW) are scheduled in Evening (€0.45/kWh).',
    moneyImpactText: 'Baseline Bill: €21.15/day (€0.00 saved yet)',
    physicalImpactText: 'Evening Draw: 17.25 kW Cap · +43.1 MW on DSO East Cable',
    crossPartyConsequence:
      'High evening demand forces BRP to burn expensive €190/MWh Gas, overloads DSO East Cable, and pulls TSO 50.00 Hz wheel down!',
    positive: false,
  });

  // Floating Popups
  const [coinPopups, setCoinPopups] = useState<FloatingCoinPopup[]>([]);

  const triggerPopup = (text: string, positive: boolean) => {
    const id = `pop-${Date.now()}-${Math.random()}`;
    setCoinPopups((prev) => [...prev, { id, text, positive }]);
    setTimeout(() => {
      setCoinPopups((prev) => prev.filter((p) => p.id !== id));
    }, 2600);
  };

  const recordActionConsequence = (
    actorRole: PlayerRole,
    actionSummary: string,
    moneyImpactText: string,
    physicalImpactText: string,
    crossPartyConsequence: string,
    positive: boolean
  ) => {
    setLastConsequence({
      id: `act-${Date.now()}`,
      actorRole,
      actionSummary,
      moneyImpactText,
      physicalImpactText,
      crossPartyConsequence,
      positive,
    });
    triggerPopup(`${moneyImpactText} · ${physicalImpactText}`, positive);
  };

  // Reset level states when level changes
  useEffect(() => {
    setActiveMarketPage('MARKET_1_DAY_AHEAD');
    setIntradayHoleRepaired(false);
    setIntradayRepairCostEurMwh(0);
    setPlayerPostedBrickSold(false);
    setTsoBackupFired(false);
    setProducerGasRamped(false);
    setHouseholdPassiveHelped(false);
    setCspImbalanceDispatched(false);
    setManualSupplyBricks(learningLevel === 1 ? 4 : 3);
    setManualDemandBricks(4);
    setIsGridCollapsed(false);
    setCollapseCountdownSec(null);
    setSpongeSnappedOnEast(false);
    setInjectorSnappedOnWest(false);
    setGopacsPuzzleSolved(false);
    setDsoCbcCapActive(false);

    if (learningLevel === 1) {
      onUpdateHemsBlock(1, { evMode: 'IDLE', laundryOn: false, heatPumpOn: true });
      onUpdateHemsBlock(4, { evMode: 'IDLE', laundryOn: false, heatPumpOn: true });
      onUpdateHemsBlock(6, { evMode: 'CHARGE_11KW', laundryOn: true, heatPumpOn: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learningLevel]);

  // Progressive Market Challenge Pages (1 -> 2: 50Hz Wheel -> 3: Intraday -> 4: Congestion -> 5: Summary)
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
        shortTitle: '1. Day-Ahead Market',
        fullTitle: 'Challenge 1: Day-Ahead Market (EPEX Spot & 17.25 kW Cap)',
        unlocked: true,
        unlocksAtLevel: 1,
      },
      {
        id: 'MARKET_2_IMBALANCE_50HZ',
        stepNum: 2,
        icon: '⚙️',
        shortTitle: '2. 50Hz Imbalance Wheel',
        fullTitle: 'Challenge 2: 50.00 Hz Imbalance Market & Grid Collapse Defense',
        unlocked: learningLevel >= 2,
        unlocksAtLevel: 2,
      },
      {
        id: 'MARKET_3_INTRADAY',
        stepNum: 3,
        icon: '🔄',
        shortTitle: '3. Intraday Market',
        fullTitle: 'Challenge 3: Intraday Continuous Market (Fix Forecast Holes Early)',
        unlocked: learningLevel >= 3,
        unlocksAtLevel: 3,
      },
      {
        id: 'MARKET_4_CONGESTION',
        stepNum: 4,
        icon: '🔌',
        shortTitle: '4. Grid Congestion',
        fullTitle: 'Challenge 4: Regional Grid Congestion & GOPACS Balanced Magnet',
        unlocked: learningLevel >= 4,
        unlocksAtLevel: 4,
      },
      {
        id: 'MARKET_5_SUMMARY',
        stepNum: 5,
        icon: '🏆',
        shortTitle: '5. Results & Savings',
        fullTitle: 'Challenge 5: Role Financial Receipt, Savings & Consequences',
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
      return 3;
    };

    const evSlot = findSlotFor((s) => s.evMode === 'CHARGE_11KW');
    const laundrySlot = findSlotFor((s) => s.laundryOn);
    const heatPumpSlots = VISUAL_SLOTS.filter((vs) =>
      vs.blockIndices.some((bi) => hemsSchedule[bi]?.heatPumpOn)
    ).map((vs) => vs.slotIndex);

    return { evSlot, laundrySlot, heatPumpSlots };
  }, [hemsSchedule]);

  // 4-Slot Market Clearing Prices, Physical 17.25 kW Cap, Throttled EV Speed & € Savings!
  const slotMarketMetrics = useMemo(() => {
    return VISUAL_SLOTS.map((vs) => {
      const bricks = slotBuckets[vs.slotIndex] || [];
      const hasEv = applianceSlotMap.evSlot === vs.slotIndex;
      const hasLaundry = applianceSlotMap.laundrySlot === vs.slotIndex;
      const hasHeatPump = applianceSlotMap.heatPumpSlots.includes(vs.slotIndex);
      const hasBatteryCharge = batteryChargeSlot === vs.slotIndex;

      const baseBricks = vs.slotIndex === 3 ? 3 : vs.slotIndex === 2 ? 4 : 3;
      const demandBricks = Math.max(
        2,
        Math.min(
          5,
          baseBricks +
            (hasEv && vs.slotIndex === 3 ? 1 : 0) -
            (!hasEv && vs.slotIndex === 3 ? 1 : 0) +
            (hasLaundry && vs.slotIndex === 3 ? 1 : 0) -
            (supplierSmartShiftBonusEur >= 3 && vs.slotIndex === 3 ? 1 : 0)
        )
      );

      const gasCount = bricks.filter((b) => b.type === 'GAS').length;
      let clearingEurKwh = 0.02;
      let clearingEurMwh = 20;

      if (vs.slotIndex === 0) {
        clearingEurKwh = 0.18;
        clearingEurMwh = 55;
      } else if (vs.slotIndex === 1) {
        clearingEurKwh = 0.28;
        clearingEurMwh = 85;
      } else if (vs.slotIndex === 2) {
        clearingEurKwh = gasCount > 0 ? 0.16 : 0.02;
        clearingEurMwh = gasCount > 0 ? 105 : 15;
      } else {
        clearingEurKwh = hasEv ? 0.45 : 0.32;
        clearingEurMwh = hasEv ? 185 : 120;
      }

      if (contractType === 'FIXED') {
        clearingEurKwh = supplierFixedRateEurKwh;
      }

      // Physical Household Load Calculation with strict 17.25 kW Cap (3×25A Fuse)
      // Base load = 1.5 kW, Heat Pump = 3.5 kW, Laundry = 2.5 kW, Battery Charge = 5.0 kW, EV = 11.0 kW
      const baseKw = 1.5;
      const heatKw = hasHeatPump ? 3.5 : 0;
      const laundryKw = hasLaundry ? 2.5 : 0;
      const rawBatteryKw = hasBatteryCharge ? 5.0 : 0;
      const rawEvKw = hasEv ? 11.0 : 0;

      const rawTotalKw = Number(
        (baseKw + heatKw + laundryKw + rawBatteryKw + rawEvKw).toFixed(2)
      );

      // Enforce fuseLimitKw (17.25 kW) cap: reduce Battery and EV charging speed if rawTotalKw > fuseLimitKw
      const nonCurtailableKw = baseKw + heatKw + laundryKw;
      const availableForChargersKw = Math.max(
        0,
        Number((fuseLimitKw - nonCurtailableKw).toFixed(2))
      );

      const actualEvKw = hasEv
        ? Number(Math.min(rawEvKw, availableForChargersKw).toFixed(2))
        : 0;
      const remainingAfterEvKw = Math.max(
        0,
        Number((availableForChargersKw - actualEvKw).toFixed(2))
      );
      const actualBatteryKw = hasBatteryCharge
        ? Number(Math.min(rawBatteryKw, remainingAfterEvKw).toFixed(2))
        : 0;

      const cappedTotalKw = Number(
        Math.min(
          fuseLimitKw,
          nonCurtailableKw + actualEvKw + actualBatteryKw
        ).toFixed(2)
      );

      const isCappedAt17Kw = rawTotalKw > fuseLimitKw;
      const evSpeedPct = hasEv ? Math.round((actualEvKw / 11.0) * 100) : 100;
      const batterySpeedPct = hasBatteryCharge
        ? Math.round((actualBatteryKw / 5.0) * 100)
        : 100;

      // 3-hour slot energy & cost
      // Note: If EV is throttled below 11.0 kW in a cheap slot, the missing kWh (33 kWh target - actualEvKw*3h)
      // spills over into the Evening slot at €0.45/kWh!
      const slotEnergyKwh = Number((cappedTotalKw * 3).toFixed(1));
      const directSlotCostEur = Number((slotEnergyKwh * clearingEurKwh).toFixed(2));
      const spilledEvKwh = hasEv ? Math.max(0, Number(((11.0 - actualEvKw) * 3).toFixed(1))) : 0;
      const spilledEvPenaltyEur =
        spilledEvKwh > 0 && vs.slotIndex !== 3
          ? Number((spilledEvKwh * (0.45 - clearingEurKwh)).toFixed(2))
          : 0;

      return {
        slotIndex: vs.slotIndex,
        demandBricks,
        supplyBricks: bricks.length,
        clearingEurKwh,
        clearingEurMwh,
        isCheapGreen: clearingEurKwh <= 0.08,
        isExpensiveRed: clearingEurKwh >= 0.35,
        rawTotalKw,
        cappedTotalKw,
        isCappedAt17Kw,
        rawEvKw,
        actualEvKw,
        evSpeedPct,
        rawBatteryKw,
        actualBatteryKw,
        batterySpeedPct,
        spilledEvKwh,
        spilledEvPenaltyEur,
        directSlotCostEur,
      };
    });
  }, [
    slotBuckets,
    applianceSlotMap,
    batteryChargeSlot,
    contractType,
    supplierFixedRateEurKwh,
    supplierSmartShiftBonusEur,
    fuseLimitKw,
  ]);

  // Household Financial Summary (Baseline Evening Peak Cost vs Current Schedule Cost & Money Saved)
  const householdFinancials = useMemo(() => {
    const baselineBillEur = 22.80; // Unoptimized: EV + Laundry + Heat Pump all in Evening (€0.45/kWh)
    const rawBillEur = slotMarketMetrics.reduce(
      (sum, m) => sum + m.directSlotCostEur + m.spilledEvPenaltyEur,
      0
    );
    const totalBillEur = Number(
      Math.max(1.5, rawBillEur - supplierSmartShiftBonusEur).toFixed(2)
    );
    const moneySavedEur = Number((baselineBillEur - totalBillEur).toFixed(2));
    const clusterMoneySavedEur = Math.round(moneySavedEur * 2500);
    return {
      baselineBillEur,
      totalBillEur,
      moneySavedEur,
      clusterMoneySavedEur,
    };
  }, [slotMarketMetrics, supplierSmartShiftBonusEur]);

  // Physics-Accurate 50.00 Hz Wheel Computation
  // Exact Equation: f_t = 50.00 + (ΔP_sys / 1,000) where 1 Brick = 180 MW
  const wheelPhysics = useMemo(() => {
    // Also factor in unbalanced GOPACS dispatch if CSP only snapped 1 end of the magnet!
    const unbalancedGopacsBrick =
      activeMarketPage === 'MARKET_4_CONGESTION'
        ? (spongeSnappedOnEast ? -1 : 0) + (injectorSnappedOnWest ? 1 : 0)
        : 0;

    const supplyBricks = Math.min(
      5,
      manualSupplyBricks +
        (intradayHoleRepaired ? 1 : 0) +
        (tsoBackupFired ? 1 : 0) +
        (producerGasRamped ? 1 : 0)
    );
    const demandBricks = Math.max(
      1,
      manualDemandBricks -
        (householdPassiveHelped ? 1 : 0) -
        (cspImbalanceDispatched ? 1 : 0) -
        unbalancedGopacsBrick
    );
    const brickDiff = supplyBricks - demandBricks;
    const deltaPMw = brickDiff * 180;
    const K_f = 1000;
    const rawFreq = 50.0 + deltaPMw / K_f;
    const frequencyHz = isGridCollapsed
      ? 0.0
      : Number(Math.max(49.45, Math.min(50.55, rawFreq)).toFixed(2));

    const imbalancePriceEurMwh =
      brickDiff === 0 ? 65 : brickDiff < 0 ? 300 : -45;

    return {
      supplyBricks,
      demandBricks,
      brickDiff,
      deltaPMw,
      frequencyHz,
      imbalancePriceEurMwh,
      isBalanced: brickDiff === 0 && !isGridCollapsed,
    };
  }, [
    activeMarketPage,
    spongeSnappedOnEast,
    injectorSnappedOnWest,
    manualSupplyBricks,
    manualDemandBricks,
    intradayHoleRepaired,
    tsoBackupFired,
    producerGasRamped,
    householdPassiveHelped,
    cspImbalanceDispatched,
    isGridCollapsed,
  ]);

  // Live 15-second Emergency Grid Collapse Countdown on Challenge 2 (50Hz Wheel)
  useEffect(() => {
    if (
      activeMarketPage === 'MARKET_2_IMBALANCE_50HZ' &&
      !wheelPhysics.isBalanced &&
      !isGridCollapsed
    ) {
      setCollapseCountdownSec((prev) => (prev === null ? 15 : prev));
    } else if (wheelPhysics.isBalanced) {
      setCollapseCountdownSec(null);
      setIsGridCollapsed(false);
    }
  }, [activeMarketPage, wheelPhysics.isBalanced, isGridCollapsed]);

  useEffect(() => {
    if (
      activeMarketPage !== 'MARKET_2_IMBALANCE_50HZ' ||
      wheelPhysics.isBalanced ||
      isGridCollapsed ||
      collapseCountdownSec === null
    ) {
      return;
    }

    const timer = setInterval(() => {
      setCollapseCountdownSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          sound.playAlertWarning();
          setIsGridCollapsed(true);
          recordActionConsequence(
            'TSO',
            '🚨 NATIONAL GRID COLLAPSE (0.00 Hz BLACKOUT)! Frequency stayed at ' +
              wheelPhysics.frequencyHz.toFixed(2) +
              ' Hz without timely TSO/BRP response.',
            '-€45,000 Emergency Blackout Loss',
            '0.00 Hz · All Generators Tripped Offline',
            'Every party is disconnected! Consumers lose power, BRP solar/gas plants trip offline, and DSO substations go dark.',
            false
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeMarketPage,
    wheelPhysics.isBalanced,
    wheelPhysics.frequencyHz,
    isGridCollapsed,
    collapseCountdownSec,
  ]);

  // Move Household Appliance to Slot (with 17.25 kW Cap & € Savings Feedback)
  const handleMoveApplianceToSlot = (
    appliance: 'EV' | 'LAUNDRY' | 'HEATPUMP' | 'BATTERY',
    targetSlot: VisualSlotIndex
  ) => {
    sound.playClick(660);
    const targetBlock = VISUAL_SLOTS[targetSlot].primaryBlockIndex;
    const slotName = VISUAL_SLOTS[targetSlot].name;

    if (appliance === 'EV') {
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((bi) => {
        if (bi === targetBlock) {
          onUpdateHemsBlock(bi, { evMode: 'CHARGE_11KW' });
        } else if (hemsSchedule[bi]?.evMode === 'CHARGE_11KW') {
          onUpdateHemsBlock(bi, { evMode: 'IDLE' });
        }
      });

      const hasLaundry = applianceSlotMap.laundrySlot === targetSlot;
      const hasHeat = applianceSlotMap.heatPumpSlots.includes(targetSlot);
      const hasBatt = batteryChargeSlot === targetSlot;
      const otherKw = 1.5 + (hasHeat ? 3.5 : 0) + (hasLaundry ? 2.5 : 0) + (hasBatt ? 5.0 : 0);
      const throttledEvKw = Math.min(11.0, Number((fuseLimitKw - otherKw).toFixed(2)));
      const isThrottled = otherKw + 11.0 > fuseLimitKw;

      if (targetSlot === 2) {
        sound.playAuctionClear();
        recordActionConsequence(
          'END_USER',
          isThrottled
            ? `Moved EV 🚗 to Sunny Afternoon, but total load hit the ${fuseLimitKw} kW house cap! EV charging speed reduced to ${throttledEvKw} kW (${Math.round(
                (throttledEvKw / 11) * 100
              )}%).`
            : `Shifted EV 🚗 (11.0 kW full speed) from Evening Peak (€0.45/kWh) to Sunny Afternoon (€0.02/kWh)!`,
          isThrottled
            ? `+€10.40/day Saved (Spilled ${(11 - throttledEvKw) * 3} kWh costs €3.80 extra)`
            : `+€14.20/day Saved (+€35,500 across 2,500 homes!)`,
          isThrottled
            ? `Capped at ${fuseLimitKw} kW (EV @ ${throttledEvKw} kW)`
            : `House Load: ${(otherKw + 11).toFixed(1)} / ${fuseLimitKw} kW SAFE`,
          `Relieves -27.5 MW from DSO Evening Peak, saves Supplier €14,200 in peak wholesale power, and absorbs BRP's midday solar!`,
          true
        );
      } else if (targetSlot === 3) {
        recordActionConsequence(
          'END_USER',
          `Scheduled EV 🚗 in Evening Peak (18:00–24:00) at €0.45/kWh.`,
          `-€14.20/day Extra Bill Cost`,
          `+27.5 MW Evening Peak on DSO East Cable`,
          `Forces BRP to fire €190/MWh Gas Peakers, pushes DSO East Cable toward overload, and drains TSO 50 Hz frequency!`,
          false
        );
      } else {
        recordActionConsequence(
          'END_USER',
          `Moved EV 🚗 to ${slotName} slot (€${slotMarketMetrics[targetSlot].clearingEurKwh.toFixed(
            2
          )}/kWh).`,
          `+€6.80/day Saved vs Evening`,
          `EV Charging @ ${throttledEvKw} kW (Cap ${fuseLimitKw} kW)`,
          `Spreads 27.5 MW of EV demand away from the 18:00–24:00 national peak.`,
          true
        );
      }
    } else if (appliance === 'LAUNDRY') {
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((bi) => {
        onUpdateHemsBlock(bi, { laundryOn: bi === targetBlock });
      });
      recordActionConsequence(
        'END_USER',
        `Moved Laundry 🧺 (2.5 kW) to ${slotName} (€${slotMarketMetrics[
          targetSlot
        ].clearingEurKwh.toFixed(2)}/kWh).`,
        targetSlot === 2 ? `+€3.20/day Saved!` : `Bill Updated`,
        `2.5 kW House Load (= 6.25 MW across 2,500 homes)`,
        `Note: Running Laundry + Heat Pump + EV in the same slot uses 7.5 kW before EV, leaving 9.75 kW under the 17.25 kW cap!`,
        targetSlot === 2
      );
    } else if (appliance === 'HEATPUMP') {
      const curOn = hemsSchedule[targetBlock]?.heatPumpOn;
      onUpdateHemsBlock(targetBlock, { heatPumpOn: !curOn });
      recordActionConsequence(
        'END_USER',
        `${!curOn ? 'Turned ON' : 'Turned OFF'} Heat Pump 🌡️ (3.5 kW) in ${slotName}.`,
        !curOn && targetSlot === 2
          ? `+€2.60 Saved by Pre-Heating with Solar!`
          : `Thermal Comfort Adjusted`,
        `3.5 kW Thermal Load · Cap ${fuseLimitKw} kW`,
        !curOn
          ? `Adds 3.5 kW in ${slotName}. If combined with EV (11 kW) + Laundry (2.5 kW), total reaches 18.5 kW -> capped at 17.25 kW (EV throttled to 9.75 kW)!`
          : `Frees up +3.5 kW of headroom under the 17.25 kW fuse so EV can charge at full 11.0 kW speed!`,
        true
      );
    } else if (appliance === 'BATTERY') {
      const nextSlot = batteryChargeSlot === targetSlot ? null : targetSlot;
      setBatteryChargeSlot(nextSlot);
      recordActionConsequence(
        'END_USER',
        nextSlot !== null
          ? `Scheduled Home Battery 🔋 (5.0 kW) to charge in ${slotName}.`
          : `Set Home Battery 🔋 to Idle in ${slotName}.`,
        nextSlot === 2 ? `+€4.50 Arbitrage Saved!` : `Battery Schedule Updated`,
        nextSlot !== null
          ? `+5.0 kW Charge (Capped at ${fuseLimitKw} kW total)`
          : `0 kW Battery Draw`,
        `Charging 2,500 home batteries in ${slotName} absorbs +12.5 MW of regional solar power, helping DSO and BRP!`,
        nextSlot === 2
      );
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
      volumeMw: 180,
      priceEurMwh: newBrick.costEurMwh,
      assetLabel: newBrick.label,
    });

    recordActionConsequence(
      'BRP',
      `BRP stacked +1 ${newBrick.label} Brick (+180 MW @ €${newBrick.costEurMwh}/MWh) into ${VISUAL_SLOTS[slotIdx].name}.`,
      newBrick.type === 'GAS'
        ? `Clearing Price rises to €110/MWh (+€19,800 Revenue)`
        : `Lowers Clearing Price to €15/MWh (+Clean Merit Order)`,
      `+180 MW Supply in ${VISUAL_SLOTS[slotIdx].name}`,
      newBrick.type === 'GAS'
        ? `Higher wholesale price increases Supplier procurement cost and End-User dynamic bills!`
        : `Cheap renewable brick lowers End-User dynamic price to €0.02/kWh, encouraging EV charging!`,
      newBrick.type !== 'GAS'
    );
  };

  const handleRemoveTopBrick = (slotIdx: VisualSlotIndex) => {
    sound.playClick(480);
    setSlotBuckets((prev) => {
      const cur = prev[slotIdx] || [];
      if (cur.length <= 1) return prev;
      return { ...prev, [slotIdx]: cur.slice(0, -1) };
    });
    recordActionConsequence(
      'BRP',
      `Withdrew 1 Supply Brick (-180 MW) from ${VISUAL_SLOTS[slotIdx].name}.`,
      `Tighter Supply Margin`,
      `-180 MW Scheduled Supply`,
      `Warning: If supply drops below demand in ${VISUAL_SLOTS[slotIdx].name}, TSO's 50.00 Hz wheel will spin LEFT into shortage!`,
      false
    );
  };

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

  const isAllSeatsGmView = isGameMaster && gmViewTab === 'GM_ALL_SEATS';
  const activeRoleMeta = ROLE_META[selectedRole];
  const levelInfo = LEVEL_BANNER_INFO[learningLevel];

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
      {/* TOP BAR 1: LEVEL PROGRESS, 6 DEDICATED ROLE TABS, GM & THEME       */}
      {/* ================================================================== */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0B111E]/95 backdrop-blur px-4 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Left: Setup & 4 Progressive Levels */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onReturnTitle}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-white hover:border-amber-400 transition-colors"
            >
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              <span>Setup</span>
            </button>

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

          {/* Center: 6 Dedicated Role Tabs (Every Role Has Its Own Dedicated Page!) */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#070B12] p-1">
            {(Object.keys(ROLE_META) as PlayerRole[]).map((roleId) => {
              const rm = ROLE_META[roleId];
              const isSelected = selectedRole === roleId && gmViewTab === 'PLAYER_ONLY';
              return (
                <button
                  key={roleId}
                  onClick={() => {
                    sound.playClick();
                    onSelectRole(roleId);
                    setGmViewTab('PLAYER_ONLY');
                  }}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-all ${
                    isSelected
                      ? 'bg-emerald-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                  title={`Open dedicated page for ${rm.fullName}`}
                >
                  <span>{rm.icon}</span>
                  <span>{rm.shortName}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Game Master All-Seats Toggle, Role Guide, Theme & Audio */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={onToggleGameMaster}
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all ${
                isGameMaster
                  ? 'border-amber-400 bg-amber-500 text-slate-950 font-extrabold'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{isGameMaster ? '👑 GM' : 'GM'}</span>
            </button>

            {isGameMaster && (
              <button
                onClick={() =>
                  setGmViewTab((v) =>
                    v === 'GM_ALL_SEATS' ? 'PLAYER_ONLY' : 'GM_ALL_SEATS'
                  )
                }
                className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition-all ${
                  gmViewTab === 'GM_ALL_SEATS'
                    ? 'border-amber-400 bg-amber-500/25 text-amber-200 shadow'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5 text-amber-400" />
                <span>All 6 Roles</span>
              </button>
            )}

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
                <Moon className="h-3.5 w-3.5" />
              ) : (
                <Sun className="h-3.5 w-3.5" />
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
      </header>

      {/* ================================================================== */}
      {/* TOP BAR 2: MARKET CHALLENGE STEPPER (1: DA -> 2: 50Hz -> 3: ID -> 4: GOPACS) */}
      {/* ================================================================== */}
      <nav className="border-b border-slate-800 bg-[#0F172A] px-4 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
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

          <div className="flex items-center gap-2.5 ml-auto">
            <FrequencyMovingWheel
              frequencyHz={wheelPhysics.frequencyHz}
              supplyBricks={wheelPhysics.supplyBricks}
              demandBricks={wheelPhysics.demandBricks}
              deltaPMw={wheelPhysics.deltaPMw}
              isGridCollapsed={isGridCollapsed}
              compact={true}
            />

            <button
              onClick={handleAdvanceNextMarketPage}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md hover:brightness-110 transition-all whitespace-nowrap"
            >
              <span>Next Challenge</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </nav>

      {/* ================================================================== */}
      {/* PROGRESSIVE LEVEL & LIVE CAUSE-CONSEQUENCE / MONEY SAVED BANNER    */}
      {/* ================================================================== */}
      <div className="border-b border-slate-800/80 bg-[#0B1220] px-4 py-3">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          {/* Left 5 Cols: Active Role Identity & Progressive Level Goal */}
          <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#070B12] p-3 flex items-start gap-3">
            <div className="text-2xl shrink-0">{activeRoleMeta.icon}</div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-mono font-extrabold ${activeRoleMeta.badgeBg}`}
                >
                  OWN PAGE: {activeRoleMeta.shortName.toUpperCase()}
                </span>
                <span className="text-[10px] font-mono font-bold text-sky-400">
                  {levelInfo.badge}
                </span>
              </div>
              <div className="text-xs font-extrabold text-white mt-1">
                {levelInfo.title}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                {levelInfo.consequenceLesson}
              </p>
            </div>
          </div>

          {/* Right 7 Cols: Live Action -> Money Saved (€) -> Cross-Party Consequence */}
          <div
            className={`lg:col-span-7 rounded-xl border p-3 transition-all ${
              lastConsequence.positive
                ? 'border-emerald-500/40 bg-emerald-950/20'
                : 'border-amber-500/40 bg-amber-950/20'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-mono font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>LIVE ACTION RESULT, MONEY SAVED (€) &amp; CROSS-PARTY RIPPLE EFFECT</span>
              </span>
              <div className="flex items-center gap-2 font-mono text-xs">
                <span
                  className={`rounded-md px-2 py-0.5 font-extrabold ${
                    lastConsequence.positive
                      ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/25 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  💶 {lastConsequence.moneyImpactText}
                </span>
                <span className="rounded-md bg-slate-900 border border-slate-700 px-2 py-0.5 font-bold text-sky-300">
                  ⚡ {lastConsequence.physicalImpactText}
                </span>
              </div>
            </div>
            <div className="text-xs font-bold text-white">
              {lastConsequence.actionSummary}
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5">
              <strong className="text-amber-300">How this affects other roles:</strong>{' '}
              {lastConsequence.crossPartyConsequence}
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================== */}
      {/* DEDICATED MARKET PAGE BODY (Each of the 6 Roles Has Its Own Page!) */}
      {/* ================================================================== */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* ================================================================ */}
        {/* CHALLENGE 1: ☀️ DAY-AHEAD MARKET (Dedicated Page for All 6 Roles)*/}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_1_DAY_AHEAD' && (
          <div className="space-y-6">
            {/* Shared 4-Slot Day-Ahead Price & Load Bar Chart */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase text-emerald-400">
                    CHALLENGE 1 · DAY-AHEAD AUCTION (EPEX MERIT ORDER: Q_S = Q_D)
                  </span>
                  <h2 className="text-lg font-extrabold text-white">
                    4 Time Slots: Hourly Price (€/kWh &amp; €/MWh) &amp; Physical Load
                  </h2>
                </div>

                {/* Live Money Saved Badge */}
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <div className="rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3 py-1.5">
                    <span className="text-slate-300">Home Bill: </span>
                    <strong className="text-white">€{householdFinancials.totalBillEur}/day</strong>
                    <span className="ml-2 text-emerald-300 font-extrabold">
                      ({householdFinancials.moneySavedEur >= 0 ? '+' : ''}€
                      {householdFinancials.moneySavedEur.toFixed(2)} Saved!)
                    </span>
                  </div>
                  <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-1.5">
                    <span className="text-slate-300">2,500 Homes Saved: </span>
                    <strong className="text-sky-300">
                      +€{householdFinancials.clusterMoneySavedEur.toLocaleString()}/day
                    </strong>
                  </div>
                </div>
              </div>

              {/* 4 Time Slot Cards */}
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

                      <div className="my-3 h-20 w-full rounded-xl bg-slate-950 border border-slate-800/80 p-2 flex items-end justify-center relative">
                        <div
                          style={{ height: `${barHeightPct}%` }}
                          className={`w-full rounded-lg transition-all duration-300 flex flex-col items-center justify-center font-mono text-xs font-extrabold ${
                            metric.isCheapGreen
                              ? 'bg-emerald-500 text-slate-950'
                              : metric.isExpensiveRed
                              ? 'bg-rose-500 text-white'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          <span>€{metric.clearingEurKwh.toFixed(2)}/kWh</span>
                          <span className="text-[10px] opacity-80">
                            (€{metric.clearingEurMwh}/MWh)
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 font-mono text-[11px]">
                        <div className="flex items-center justify-between text-slate-400">
                          <span>House Draw:</span>
                          <span
                            className={
                              metric.isCappedAt17Kw
                                ? 'text-amber-300 font-bold'
                                : 'text-emerald-400 font-bold'
                            }
                          >
                            {metric.cappedTotalKw} / {fuseLimitKw} kW
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-400">
                          <span>Slot Cost:</span>
                          <span className="text-white font-bold">
                            €{metric.directSlotCostEur.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ============================================================ */}
            {/* ROLE 1 DEDICATED PAGE: 🏠 END_USER (SMART HOUSEHOLD CONSUMER) */}
            {/* ============================================================ */}
            {(selectedRole === 'END_USER' || isAllSeatsGmView) && (
              <div className="rounded-2xl border border-emerald-500/40 bg-[#0B1220] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">🏠</span>
                    <div>
                      <div className="text-[11px] font-mono font-bold uppercase text-emerald-400">
                        DEDICATED ROLE PAGE 1/6 · END-USER CONSUMER (SMART HOME ×2,500)
                      </div>
                      <h3 className="text-base font-extrabold text-white">
                        Move Appliances to Save € Money — Capped at {fuseLimitKw} kW (Exceeding {fuseLimitKw} kW Reduces EV Charging Speed!)
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex gap-1 rounded-xl border border-slate-800 bg-[#070B12] p-1 text-xs">
                      <button
                        onClick={() => onSelectContract('DYNAMIC')}
                        className={`rounded-lg px-2.5 py-1 font-bold ${
                          contractType === 'DYNAMIC'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'text-slate-400'
                        }`}
                      >
                        Dynamic EPEX
                      </button>
                      <button
                        onClick={() => onSelectContract('FIXED')}
                        className={`rounded-lg px-2.5 py-1 font-bold ${
                          contractType === 'FIXED'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-400'
                        }`}
                      >
                        Fixed (€{supplierFixedRateEurKwh.toFixed(2)})
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4 Visual Slot Columns with Physical 17.25 kW Cap & Charging Speed Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {VISUAL_SLOTS.map((vs) => {
                    const metric = slotMarketMetrics[vs.slotIndex];
                    const hasEv = applianceSlotMap.evSlot === vs.slotIndex;
                    const hasLaundry = applianceSlotMap.laundrySlot === vs.slotIndex;
                    const hasHeat = applianceSlotMap.heatPumpSlots.includes(vs.slotIndex);
                    const hasBatt = batteryChargeSlot === vs.slotIndex;

                    return (
                      <div
                        key={vs.slotIndex}
                        className={`rounded-2xl border p-3.5 flex flex-col justify-between min-h-[260px] transition-all ${
                          metric.isCheapGreen
                            ? 'border-emerald-500/50 bg-emerald-500/10'
                            : metric.isExpensiveRed
                            ? 'border-rose-500/40 bg-rose-500/10'
                            : 'border-slate-800 bg-[#070B12]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                            <span className="text-xs font-extrabold text-white">
                              {vs.icon} {vs.name} ({vs.timeRange})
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
                              €{metric.clearingEurKwh.toFixed(2)}/kWh
                            </span>
                          </div>

                          {/* Physical 17.25 kW Load Meter per Slot */}
                          <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950/90 p-2 font-mono text-[11px]">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">Slot Load:</span>
                              <span
                                className={
                                  metric.isCappedAt17Kw
                                    ? 'text-amber-300 font-extrabold'
                                    : 'text-emerald-400 font-bold'
                                }
                              >
                                {metric.cappedTotalKw} / {fuseLimitKw} kW
                              </span>
                            </div>
                            {metric.isCappedAt17Kw && (
                              <div className="text-[10px] text-amber-300 mt-0.5 leading-tight">
                                ⚠️ Raw {metric.rawTotalKw} kW capped at {fuseLimitKw} kW! EV charging speed reduced to {metric.actualEvKw} kW ({metric.evSpeedPct}%).
                              </div>
                            )}
                          </div>

                          {/* Active Appliances in this Slot */}
                          <div className="my-2.5 space-y-1.5">
                            <div className="rounded border border-slate-800 bg-slate-900/70 px-2 py-1 text-[10px] font-mono text-slate-400 flex justify-between">
                              <span>💡 Base House Load</span>
                              <span>1.5 kW</span>
                            </div>

                            {hasEv && (
                              <div
                                className={`rounded-xl border p-2 shadow ${
                                  metric.isCappedAt17Kw
                                    ? 'border-amber-400 bg-amber-500/20'
                                    : 'border-emerald-400 bg-emerald-500/25'
                                }`}
                              >
                                <div className="flex items-center justify-between text-xs font-extrabold text-white">
                                  <span>🚗 EV Charger</span>
                                  <span className="font-mono">
                                    {metric.actualEvKw} / 11.0 kW
                                  </span>
                                </div>
                                <div className="text-[10px] font-mono text-emerald-200 mt-0.5">
                                  Speed: {metric.evSpeedPct}% · Cost: €
                                  {(metric.actualEvKw * 3 * metric.clearingEurKwh).toFixed(2)}
                                  {metric.spilledEvPenaltyEur > 0
                                    ? ` (+€${metric.spilledEvPenaltyEur} spill)`
                                    : ''}
                                </div>
                              </div>
                            )}

                            {hasLaundry && (
                              <div className="rounded-xl border border-sky-400 bg-sky-500/25 p-2 flex items-center justify-between text-xs font-extrabold text-white">
                                <span>🧺 Laundry</span>
                                <span className="font-mono">
                                  2.5 kW (€{(2.5 * 3 * metric.clearingEurKwh).toFixed(2)})
                                </span>
                              </div>
                            )}

                            {hasHeat && (
                              <div className="rounded-xl border border-amber-400/60 bg-amber-500/15 p-2 flex items-center justify-between text-xs font-bold text-amber-200">
                                <span>🌡️ Heat Pump</span>
                                <span className="font-mono">
                                  3.5 kW (€{(3.5 * 3 * metric.clearingEurKwh).toFixed(2)})
                                </span>
                              </div>
                            )}

                            {hasBatt && (
                              <div className="rounded-xl border border-teal-400/60 bg-teal-500/20 p-2 flex items-center justify-between text-xs font-bold text-teal-200">
                                <span>🔋 Battery Charge</span>
                                <span className="font-mono">
                                  {metric.actualBatteryKw} / 5.0 kW
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Interactive Toggle Buttons for Slot */}
                        <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-1 text-[11px] font-bold">
                          <button
                            onClick={() => handleMoveApplianceToSlot('EV', vs.slotIndex)}
                            className={`rounded-lg py-1.5 transition-colors ${
                              hasEv
                                ? 'bg-emerald-500 text-slate-950 font-extrabold'
                                : 'bg-slate-800 text-slate-200 hover:bg-emerald-500/30'
                            }`}
                          >
                            {hasEv ? '🚗 EV Here' : '+🚗 Move EV'}
                          </button>
                          <button
                            onClick={() => handleMoveApplianceToSlot('LAUNDRY', vs.slotIndex)}
                            className={`rounded-lg py-1.5 transition-colors ${
                              hasLaundry
                                ? 'bg-sky-400 text-slate-950 font-extrabold'
                                : 'bg-slate-800 text-slate-200 hover:bg-sky-500/30'
                            }`}
                          >
                            {hasLaundry ? '🧺 On Here' : '+🧺 Laundry'}
                          </button>
                          <button
                            onClick={() => handleMoveApplianceToSlot('HEATPUMP', vs.slotIndex)}
                            className={`rounded-lg py-1.5 transition-colors ${
                              hasHeat
                                ? 'bg-amber-400 text-slate-950 font-extrabold'
                                : 'bg-slate-800 text-slate-300 hover:bg-amber-500/30'
                            }`}
                          >
                            {hasHeat ? '🌡️ Heat ON' : '+🌡️ Heat Pump'}
                          </button>
                          <button
                            onClick={() => handleMoveApplianceToSlot('BATTERY', vs.slotIndex)}
                            className={`rounded-lg py-1.5 transition-colors ${
                              hasBatt
                                ? 'bg-teal-400 text-slate-950 font-extrabold'
                                : 'bg-slate-800 text-slate-300 hover:bg-teal-500/30'
                            }`}
                          >
                            {hasBatt ? '🔋 Charging' : '+🔋 Charge'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ============================================================ */}
            {/* ROLE 2 DEDICATED PAGE: 🏷️ SUPPLIER (RETAIL TARIFFS & HEDGING)*/}
            {/* ============================================================ */}
            {(selectedRole === 'SUPPLIER' || isAllSeatsGmView) && (
              <div className="rounded-2xl border border-violet-500/40 bg-[#0B1220] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">🏷️</span>
                    <div>
                      <div className="text-[11px] font-mono font-bold uppercase text-violet-400">
                        DEDICATED ROLE PAGE 2/6 · ENERGY SUPPLIER (LEVERANCIER)
                      </div>
                      <h3 className="text-base font-extrabold text-white">
                        Set Retail Tariffs, Smart-Shift Rebates &amp; Day-Ahead Wholesale Hedge
                      </h3>
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs">
                    <span className="text-slate-300">Supplier Net Margin: </span>
                    <strong className="text-emerald-300">
                      +€
                      {(
                        18500 +
                        (supplierSmartShiftBonusEur >= 3 ? 14200 : 0) +
                        Math.round((supplierFixedRateEurKwh - 0.28) * 65000)
                      ).toLocaleString()}
                      /day
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Control 1: Fixed Retail Tariff */}
                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-violet-300">1. Fixed Retail Tariff</span>
                      <span className="font-mono text-sm text-white">
                        €{supplierFixedRateEurKwh.toFixed(2)}/kWh
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.22}
                      max={0.42}
                      step={0.02}
                      value={supplierFixedRateEurKwh}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setSupplierFixedRateEurKwh(v);
                        recordActionConsequence(
                          'SUPPLIER',
                          `Supplier set Fixed Retail Tariff to €${v.toFixed(2)}/kWh.`,
                          v > 0.36
                            ? `-€8,400 Churn Loss (Tariff too high!)`
                            : `+€${Math.round((v - 0.24) * 85000).toLocaleString()} Retail Margin`,
                          `2,500 Retail Homes Billed @ €${v.toFixed(2)}/kWh`,
                          v > 0.34
                            ? `End-Users switch to Dynamic EPEX contracts to escape high fixed rates!`
                            : `Protects End-Users from evening price spikes while keeping stable supplier margin.`,
                          v <= 0.36
                        );
                      }}
                      className="w-full accent-violet-400"
                    />
                    <p className="text-[11px] text-slate-400">
                      Higher tariff increases revenue per kWh, but &gt;€0.36/kWh causes customers to defect to competitors.
                    </p>
                  </div>

                  {/* Control 2: Smart EV Shift Rebate */}
                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-emerald-300">2. Afternoon EV Shift Bonus</span>
                      <span className="font-mono text-sm text-emerald-400">
                        +€{supplierSmartShiftBonusEur.toFixed(2)}/home
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[0, 3, 5].map((bon) => (
                        <button
                          key={bon}
                          onClick={() => {
                            sound.playAuctionClear();
                            setSupplierSmartShiftBonusEur(bon);
                            if (bon >= 3) {
                              handleMoveApplianceToSlot('EV', 2);
                            }
                            recordActionConsequence(
                              'SUPPLIER',
                              `Supplier offered +€${bon}/day Smart-Shift Rebate to households who charge EVs in Sunny Afternoon.`,
                              bon >= 3
                                ? `+€14,200 Saved on Evening Peak Wholesale Procurement!`
                                : `€0 Rebate Paid (High Evening Peak Exposure)`,
                              bon >= 3 ? `-27.5 MW Shifted off Evening Peak` : `Unshifted Evening Peak`,
                              `End-Users save +€${bon}/day on their bill, DSO East Cable congestion drops, and Supplier avoids buying €185/MWh evening power!`,
                              bon >= 3
                            );
                          }}
                          className={`rounded-lg py-2 font-mono text-xs font-extrabold ${
                            supplierSmartShiftBonusEur === bon
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          €{bon}/day
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Paying End-Users €3/day to charge in the afternoon saves you €14,200/day in €185/MWh evening wholesale costs!
                    </p>
                  </div>

                  {/* Control 3: Wholesale Day-Ahead Hedge % */}
                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-sky-300">3. Day-Ahead Volume Hedge</span>
                      <span className="font-mono text-sm text-white">
                        {supplierDayAheadHedgePct}% Hedged
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={100}
                      step={10}
                      value={supplierDayAheadHedgePct}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        setSupplierDayAheadHedgePct(pct);
                        recordActionConsequence(
                          'SUPPLIER',
                          `Supplier locked in ${pct}% of customer demand in Day-Ahead auction.`,
                          pct >= 90
                            ? `+€9,600 Saved vs Real-Time Imbalance Exposure`
                            : `Exposed to €300/MWh Real-Time Imbalance on ${100 - pct}% volume`,
                          `${pct}% Demand Hedged in EPEX`,
                          `Higher Day-Ahead hedging gives BRP clear demand signals and shields Supplier from TenneT imbalance penalties.`,
                          pct >= 80
                        );
                      }}
                      className="w-full accent-sky-400"
                    />
                    <p className="text-[11px] text-slate-400">
                      Unhedged customer demand must be bought in real time at TenneT&apos;s €300/MWh imbalance penalty price!
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================ */}
            {/* ROLE 3 DEDICATED PAGE: ⚡ BRP (POWER PRODUCER / E-PROGRAM)   */}
            {/* ============================================================ */}
            {(selectedRole === 'BRP' || isAllSeatsGmView) && (
              <div className="rounded-2xl border border-amber-500/40 bg-[#0B1220] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">⚡</span>
                    <div>
                      <div className="text-[11px] font-mono font-bold uppercase text-amber-400">
                        DEDICATED ROLE PAGE 3/6 · BRP POWER PRODUCER (MERIT ORDER BUCKETS)
                      </div>
                      <h3 className="text-base font-extrabold text-white">
                        Stack Green €0 Solar/Wind Bricks Before Orange €110 Gas Bricks to Meet Demand
                      </h3>
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 font-mono text-xs">
                    <span className="text-slate-300">BRP Wholesale Revenue: </span>
                    <strong className="text-amber-300">
                      +€
                      {slotMarketMetrics
                        .reduce((acc, m) => acc + m.supplyBricks * 180 * m.clearingEurMwh, 0)
                        .toLocaleString()}
                      /day
                    </strong>
                  </div>
                </div>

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
                          Clears @ €{metric.clearingEurMwh}/MWh
                        </div>
                        <div className="text-[10px] font-mono text-amber-300">
                          Rev: +€{(bricks.length * 180 * metric.clearingEurMwh).toLocaleString()}
                        </div>

                        <div className="relative mt-2 h-40 w-full rounded-b-xl border-2 border-t-0 border-sky-400/50 bg-sky-950/20 p-2 flex flex-col-reverse justify-start gap-1.5 overflow-hidden">
                          <div
                            className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-dashed border-sky-300 flex justify-end pr-1"
                            style={{ bottom: `${Math.min(90, metric.demandBricks * 22)}%` }}
                          >
                            <span className="bg-slate-950 px-1 text-[9px] font-mono text-sky-300">
                              Demand: {metric.demandBricks}🧱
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

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <button
                    onClick={() => handleAddBrickToBucket(selectedSlot, 'SOLAR')}
                    className="rounded-xl border border-emerald-500/50 bg-emerald-500/15 py-2.5 text-xs font-extrabold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    +☀️ Add Solar Brick (€0/MWh)
                  </button>
                  <button
                    onClick={() => handleAddBrickToBucket(selectedSlot, 'WIND')}
                    className="rounded-xl border border-emerald-500/50 bg-emerald-500/15 py-2.5 text-xs font-extrabold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    +💨 Add Wind Brick (€0/MWh)
                  </button>
                  <button
                    onClick={() => handleAddBrickToBucket(selectedSlot, 'GAS')}
                    className="rounded-xl border border-amber-500/50 bg-amber-500/15 py-2.5 text-xs font-extrabold text-amber-300 hover:bg-amber-500/25"
                  >
                    +🔥 Add Gas Brick (€110/MWh)
                  </button>
                  <button
                    onClick={() => handleRemoveTopBrick(selectedSlot)}
                    className="rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-bold text-slate-300 hover:text-rose-400"
                  >
                    - Withdraw Top Brick
                  </button>
                </div>
              </div>
            )}

            {/* ============================================================ */}
            {/* ROLE 4 DEDICATED PAGE: ⚖️ TSO (NATIONAL 50Hz RESERVE PREP)   */}
            {/* ============================================================ */}
            {(selectedRole === 'TSO' || isAllSeatsGmView) && (
              <div className="rounded-2xl border border-sky-500/40 bg-[#0B1220] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">⚖️</span>
                    <div>
                      <div className="text-[11px] font-mono font-bold uppercase text-sky-400">
                        DEDICATED ROLE PAGE 4/6 · TSO NATIONAL 50.00 Hz OPERATOR (TENNET)
                      </div>
                      <h3 className="text-base font-extrabold text-white">
                        Procure Standby FCR/aFRR Reserves Before Delivery &amp; Verify National Balance
                      </h3>
                    </div>
                  </div>
                  <div className="rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-mono text-xs">
                    <span className="text-slate-300">Standby Reserve Armed: </span>
                    <strong className="text-sky-300">{tsoStandbyReserveMw} MW</strong>
                    <span className="ml-2 text-emerald-300">
                      (Blackout Risk: {tsoStandbyReserveMw >= 180 ? 'LOW ✅' : 'HIGH 🚨'})
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      mw: 90,
                      costEur: 4500,
                      label: '90 MW Minimal FCR',
                      desc: 'Cheap standby cost (€4,500), but CANNOT cover a full -180 MW storm cloud drop without manual emergency help!',
                    },
                    {
                      mw: 180,
                      costEur: 9000,
                      label: '180 MW Standard aFRR (1 Brick)',
                      desc: 'Covers 1 full missing brick (+180 MW) automatically. Saves €250,000 in avoided National Grid Collapse!',
                    },
                    {
                      mw: 360,
                      costEur: 18000,
                      label: '360 MW N-1 Storm Shield (2 Bricks)',
                      desc: 'Maximum protection against dual plant + cloud outages, at higher reserve procurement cost (€18,000).',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.mw}
                      onClick={() => {
                        sound.playAuctionClear();
                        setTsoStandbyReserveMw(opt.mw);
                        onUpdateTso({ procuredAfrrMw: opt.mw, reserveBudgetSpentEur: opt.costEur });
                        recordActionConsequence(
                          'TSO',
                          `TSO procured ${opt.mw} MW of standby FCR/aFRR balancing reserve (-€${opt.costEur.toLocaleString()}).`,
                          opt.mw >= 180
                            ? `+€241,000 Blackout Damage Avoided`
                            : `Saved €4,500 reserve fee, but High Blackout Risk!`,
                          `${opt.mw} MW Reserve Armed for 50.00 Hz Wheel`,
                          `Gives CSP and BRP reserve capacity payments and shields all Dutch households from a 49.50 Hz grid collapse!`,
                          opt.mw >= 180
                        );
                      }}
                      className={`rounded-xl border p-4 text-left transition-all flex flex-col justify-between ${
                        tsoStandbyReserveMw === opt.mw
                          ? 'border-sky-400 bg-sky-500/20 shadow-lg'
                          : 'border-slate-800 bg-[#070B12] hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-white">
                            {opt.label}
                          </span>
                          <span className="font-mono text-xs font-bold text-amber-300">
                            -€{opt.costEur.toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 mt-1.5 leading-snug">
                          {opt.desc}
                        </p>
                      </div>
                      <div className="mt-3 text-[11px] font-mono font-bold text-sky-300">
                        {tsoStandbyReserveMw === opt.mw
                          ? '✅ Armed for Challenge 2 (50Hz Wheel)'
                          : 'Tap to Procure →'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ============================================================ */}
            {/* ROLE 5 DEDICATED PAGE: 🔌 DSO (REGIONAL CABLE OPERATOR)      */}
            {/* ============================================================ */}
            {(selectedRole === 'DSO' || isAllSeatsGmView) && (
              <div className="rounded-2xl border border-rose-500/40 bg-[#0B1220] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">🔌</span>
                    <div>
                      <div className="text-[11px] font-mono font-bold uppercase text-rose-400">
                        DEDICATED ROLE PAGE 5/6 · DSO REGIONAL GRID OPERATOR (LIANDER / ENEXIS)
                      </div>
                      <h3 className="text-base font-extrabold text-white">
                        Inspect Regional Cable Forecasts &amp; Arm Capacity Limiting Contracts (CBC)
                      </h3>
                    </div>
                  </div>
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-mono text-xs">
                    <span className="text-slate-300">East Substation Risk: </span>
                    <strong className={dsoCbcCapActive ? 'text-emerald-300' : 'text-rose-300'}>
                      {dsoCbcCapActive ? '92% SAFE (Saved €65,000 Outage)' : '138% OVERLOAD WARNING'}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-white">
                        🔌 East Region Cable (Gelderland Solar + 2,500 Homes)
                      </span>
                      <span className="font-mono text-xs font-bold text-amber-300">
                        Max Capacity: 3 Bricks (540 MW)
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      When Day-Ahead Afternoon price hits <strong>€0.02/kWh</strong>, all 2,500 households plug in EVs while rooftop solar exports at peak—pushing East Cable to <strong>5 Bricks (167%)</strong>!
                    </p>
                    <button
                      onClick={() => {
                        sound.playAuctionClear();
                        const next = !dsoCbcCapActive;
                        setDsoCbcCapActive(next);
                        recordActionConsequence(
                          'DSO',
                          next
                            ? `DSO activated a Day-Ahead Capacity Limiting Contract (CBC -1 Brick) in East Region (-€4,200 fee).`
                            : `DSO deactivated the East Region Capacity Limiting Contract.`,
                          next
                            ? `+€60,800 Saved (Avoided €65,000 Substation Burnout!)`
                            : `High Risk of €65,000 Regional Blackout in Challenge 4`,
                          next ? `East Cable Peak Capped by -180 MW` : `Uncapped 5-Brick Peak`,
                          `Pre-capping industrial & solar peak in East Region gives CSP and End-Users breathing room during Challenge 4!`,
                          next
                        );
                      }}
                      className={`w-full rounded-xl py-2.5 text-xs font-extrabold transition-all ${
                        dsoCbcCapActive
                          ? 'bg-emerald-500 text-slate-950'
                          : 'border border-rose-400 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                      }`}
                    >
                      {dsoCbcCapActive
                        ? '✅ CBC Peak Cap Active (-180 MW · Saved €60,800 Outage)'
                        : '🛡️ Activate Pre-Round CBC Capacity Cap (-€4,200 → Saves €65,000 Outage)'}
                    </button>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-white">
                        🪙 Set GOPACS Congestion Bounty for CSP
                      </span>
                      <span className="font-mono text-sm font-extrabold text-amber-400">
                        €{dsoGopacsBountyEurMwh}/MWh
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[35, 50, 75].map((bounty) => (
                        <button
                          key={bounty}
                          onClick={() => {
                            sound.playClick();
                            setDsoGopacsBountyEurMwh(bounty);
                            recordActionConsequence(
                              'DSO',
                              `DSO posted €${bounty}/MWh GOPACS Congestion Bounty for East Region relief.`,
                              `Bounty Budget: €${(bounty * 180).toLocaleString()} (Saves €65,000 Transformer)`,
                              `Target Relief: -180 MW East / +180 MW West`,
                              `Higher bounty incentivizes CSP aggregators to dispatch flexible batteries and EV fleets in Challenge 4!`,
                              bounty >= 50
                            );
                          }}
                          className={`rounded-lg py-2 font-mono text-xs font-extrabold ${
                            dsoGopacsBountyEurMwh === bounty
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          €{bounty}/MWh
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      In Challenge 4, CSP earns this bounty per MWh for solving your East Cable overload without disturbing TSO&apos;s 50 Hz balance.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================ */}
            {/* ROLE 6 DEDICATED PAGE: 🧲 CSP (FLEXIBILITY AGGREGATOR VPP)   */}
            {/* ============================================================ */}
            {(selectedRole === 'CSP' || isAllSeatsGmView) && (
              <div className="rounded-2xl border border-teal-500/40 bg-[#0B1220] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">🧲</span>
                    <div>
                      <div className="text-[11px] font-mono font-bold uppercase text-teal-400">
                        DEDICATED ROLE PAGE 6/6 · CSP FLEXIBILITY AGGREGATOR (VPP)
                      </div>
                      <h3 className="text-base font-extrabold text-white">
                        Charge Virtual Power Plant Batteries at €0.02 Afternoon &amp; Prepare GOPACS Flex
                      </h3>
                    </div>
                  </div>
                  <div className="rounded-xl border border-teal-500/40 bg-teal-500/15 px-3 py-1.5 font-mono text-xs">
                    <span className="text-slate-300">CSP Flex Revenue Potential: </span>
                    <strong className="text-teal-300">
                      +€{(dsoGopacsBountyEurMwh * 180 + 10800).toLocaleString()}/day
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-4 space-y-2.5">
                    <div className="text-xs font-extrabold text-white">
                      🔋 Step 1: Charge 180 MW Battery Fleet in Sunny Afternoon (€15/MWh)
                    </div>
                    <p className="text-xs text-slate-300">
                      Soak up cheap midday solar in East Netherlands (`-€2,700` charge cost) so your fleet has 100% State-of-Charge ready to sell in Intraday (`+€10,800`), 50 Hz Imbalance (`+€54,000`), or GOPACS (`+€9,000`)!
                    </p>
                    <button
                      onClick={() => {
                        sound.playAuctionClear();
                        setBatteryChargeSlot(2);
                        recordActionConsequence(
                          'CSP',
                          `CSP scheduled 180 MW Virtual Power Plant battery fleet to charge during Sunny Afternoon (€15/MWh).`,
                          `+€24,300 Expected Arbitrage Profit (Buy @ €15 → Sell @ €150/MWh)`,
                          `+180 MW Midday Solar Absorbed in East Node`,
                          `Helps DSO prevent midday solar export overload and arms 180 MW of fast flexibility for TSO & BRP in Challenges 2–4!`,
                          true
                        );
                      }}
                      className="w-full rounded-xl bg-teal-400 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-teal-300 transition-all shadow"
                    >
                      ⚡ Arm 180 MW VPP Fleet in Afternoon Slot (+€24,300 Arbitrage)
                    </button>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#070B12] p-4 space-y-2">
                    <div className="text-xs font-extrabold text-white">
                      🤝 How CSP Connects All Other 5 Roles:
                    </div>
                    <ul className="text-xs text-slate-300 space-y-1.5">
                      <li>
                        • <strong className="text-emerald-300">End-Users:</strong> You pay households a bonus to control half their home battery &amp; EV charger.
                      </li>
                      <li>
                        • <strong className="text-amber-300">BRP:</strong> You sell replacement 180 MW bricks on Intraday for <strong>€60/MWh</strong> so BRP avoids €300/MWh fines.
                      </li>
                      <li>
                        • <strong className="text-rose-300">DSO &amp; TSO:</strong> You dispatch balanced pairs (`-180 MW East / +180 MW West`) on GOPACS to earn <strong>+€{(dsoGopacsBountyEurMwh * 180).toLocaleString()}</strong>!
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* CHALLENGE 2: ⚙️ 50.00 Hz IMBALANCE WHEEL & GRID COLLAPSE DEFENSE */}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_2_IMBALANCE_50HZ' && (
          <div className="space-y-6">
            {/* Educational Banner: Why the Imbalance Market Exists & Synchronous Physics */}
            <div className="rounded-2xl border border-sky-500/40 bg-[#0B1220] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase text-sky-400">
                    CHALLENGE 2 (UNLOCKED AT LEVEL 2) · WHY THE 50.00 Hz IMBALANCE MARKET IS CRITICAL
                  </span>
                  <h2 className="text-lg font-extrabold text-white">
                    Real-Time Cloud Shock (-180 MW): Keep the Bidirectional 50.00 Hz Wheel Balanced or the Grid Collapses!
                  </h2>
                </div>
                <span className="rounded-xl border border-sky-400/40 bg-sky-500/10 px-3 py-1 font-mono text-xs font-bold text-sky-300">
                  Physics Law: f_t = 50.00 + (P_supply - P_demand) / 1,000 MW/Hz
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3">
                  <div className="font-extrabold text-amber-300">
                    1. Why Day-Ahead Isn&apos;t Enough
                  </div>
                  <p className="text-slate-300 mt-1 leading-snug">
                    Copper wires cannot store electricity. When a storm cloud unexpectedly blocks <strong>180 MW of solar</strong> in real time, <strong>Demand (4 Bricks) &gt; Supply (3 Bricks)</strong>.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3">
                  <div className="font-extrabold text-rose-300">
                    2. Bidirectional Wheel Physics (↺ vs ↻)
                  </div>
                  <p className="text-slate-300 mt-1 leading-snug">
                    When <strong>Demand &gt; Supply</strong>, missing energy is pulled from spinning generator rotors, slowing them down (<strong>&lt;50.00 Hz · Wheel spins LEFT ↺</strong>). When <strong>Supply &gt; Demand</strong>, generators speed up (<strong>&gt;50.00 Hz · Wheel spins RIGHT ↻</strong>).
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3">
                  <div className="font-extrabold text-emerald-300">
                    3. Consequences &amp; Grid Collapse
                  </div>
                  <p className="text-slate-300 mt-1 leading-snug">
                    TenneT&apos;s Imbalance Market pays <strong>€300/MWh</strong> to anyone who injects power during a shortage. If TSO &amp; market parties fail to respond before the <strong>15s countdown</strong> ends, frequency hits 49.50 Hz and <strong>the entire grid collapses</strong>!
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 7 Cols: Bidirectional 50.00 Hz Moving Wheel */}
              <div className="lg:col-span-7">
                <FrequencyMovingWheel
                  frequencyHz={wheelPhysics.frequencyHz}
                  supplyBricks={wheelPhysics.supplyBricks}
                  demandBricks={wheelPhysics.demandBricks}
                  deltaPMw={wheelPhysics.deltaPMw}
                  imbalancePriceEurMwh={wheelPhysics.imbalancePriceEurMwh}
                  collapseCountdownSec={collapseCountdownSec}
                  isGridCollapsed={isGridCollapsed}
                  onResetGridCollapse={() => {
                    sound.playAuctionClear();
                    setIsGridCollapsed(false);
                    setManualSupplyBricks(4);
                    setManualDemandBricks(4);
                    setCollapseCountdownSec(null);
                    recordActionConsequence(
                      'TSO',
                      'Executed Emergency Black-Start: Synchronized generators and restored 50.00 Hz balance.',
                      'Grid Restored (Avoid future blackouts!)',
                      '50.00 Hz · ΔP = 0 MW',
                      'All 6 roles reconnected to the 380 kV national ring.',
                      true
                    );
                  }}
                  compact={false}
                />
              </div>

              {/* Right 5 Cols: Role-Specific 50Hz Imbalance Actions & Money Saved/Earned */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0B1220] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <div>
                    <span className="text-[11px] font-mono font-bold uppercase text-sky-400">
                      YOUR ROLE ON CHALLENGE 2: {activeRoleMeta.shortName.toUpperCase()}
                    </span>
                    <h3 className="text-base font-extrabold text-white mt-0.5">
                      Act Now to Center the 50.00 Hz Wheel &amp; Earn/Save €
                    </h3>
                  </div>
                </div>

                {/* Role-Tailored Action Cards showing exact € Money & Cross-Party Impact */}
                <div className="space-y-2.5">
                  {/* Action for END_USER / SUPPLIER */}
                  <button
                    onClick={() => {
                      sound.playAuctionClear();
                      setHouseholdPassiveHelped(true);
                      setIsGridCollapsed(false);
                      onUpdateHemsBlock(4, { batteryMode: 'DISCHARGE', evMode: 'IDLE' });
                      recordActionConsequence(
                        'END_USER',
                        '🏠 Smart Households paused EV charging & discharged Home Batteries (-1 Demand Brick = +180 MW relief)!',
                        '+€18.50/home Earned (+€46,250 across 2,500 homes!)',
                        '50.00 Hz Restored · Wheel Stopped Spinning Left!',
                        'Saves TSO from activating expensive mFRRda reserves, protects BRP from imbalance fines, and prevents a National Blackout!',
                        true
                      );
                    }}
                    disabled={householdPassiveHelped}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all flex items-center justify-between ${
                      selectedRole === 'END_USER' || selectedRole === 'SUPPLIER'
                        ? 'ring-2 ring-emerald-400 '
                        : ''
                    }${
                      householdPassiveHelped
                        ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                        : 'border-emerald-400 bg-emerald-500/20 text-white hover:bg-emerald-500/30 shadow-lg'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">
                        🏠 Consumer / Supplier: Discharge Home Batteries (-1 Demand Brick)
                      </div>
                      <div className="text-[11px] font-mono text-emerald-300">
                        2,500 homes cut 180 MW demand &amp; earn TenneT €300/MWh bonus
                      </div>
                    </div>
                    <span className="rounded-lg bg-emerald-400 px-2.5 py-1 font-mono text-xs font-extrabold text-slate-950 shrink-0">
                      {householdPassiveHelped ? 'Done ✅' : '+€46,250'}
                    </span>
                  </button>

                  {/* Action for BRP */}
                  <button
                    onClick={() => {
                      sound.playGopacsMatch();
                      setProducerGasRamped(true);
                      setIsGridCollapsed(false);
                      onUpdateBrp({ liveOverrideMw: 180 });
                      recordActionConsequence(
                        'BRP',
                        '⚡ BRP Producer ramped up fast Gas CCGT turbine (+1 Supply Brick = +180 MW) to cover the solar cloud drop!',
                        '+€34,200 Imbalance Penalty Avoided (Cost €19,800 Gas vs €54,000 Fine)',
                        '+180 MW Supply · 50.00 Hz Restored!',
                        'Restores BRP E-Program balance, stops the 50.00 Hz wheel from spinning counter-clockwise, and saves TSO reserves!',
                        true
                      );
                    }}
                    disabled={producerGasRamped}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all flex items-center justify-between ${
                      selectedRole === 'BRP' ? 'ring-2 ring-amber-400 ' : ''
                    }${
                      producerGasRamped
                        ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                        : 'border-amber-400/70 bg-amber-500/15 text-white hover:bg-amber-500/25'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">
                        ⚡ BRP Producer: Ramp Up Fast Gas Turbine (+1 Supply Brick)
                      </div>
                      <div className="text-[11px] font-mono text-amber-300">
                        Avoids €54,000 TenneT imbalance fine (Net Save: +€34,200)
                      </div>
                    </div>
                    <span className="rounded-lg bg-amber-400 px-2.5 py-1 font-mono text-xs font-extrabold text-slate-950 shrink-0">
                      {producerGasRamped ? 'Done ✅' : 'Save €34k'}
                    </span>
                  </button>

                  {/* Action for TSO */}
                  <button
                    onClick={() => {
                      sound.playGopacsMatch();
                      setTsoBackupFired(true);
                      setIsGridCollapsed(false);
                      onUpdateTso({ manualMfrrdaActivatedMw: 180, systemFrequencyHz: 50.0 });
                      recordActionConsequence(
                        'TSO',
                        '⚖️ TSO TenneT fired +180 MW of emergency aFRR/mFRRda reserve power!',
                        '+€250,000 National Blackout Avoided (Billed €54,000 to short BRPs)',
                        '50.00 Hz Locked · Collapse Timer Cancelled!',
                        'Saves the entire Dutch grid from collapsing below 49.50 Hz and bills unbalanced BRPs €300/MWh for the rescue!',
                        true
                      );
                    }}
                    disabled={tsoBackupFired}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all flex items-center justify-between ${
                      selectedRole === 'TSO' ? 'ring-2 ring-sky-400 ' : ''
                    }${
                      tsoBackupFired
                        ? 'border-sky-500/40 bg-sky-950/30 text-sky-300'
                        : 'border-sky-400/70 bg-sky-500/15 text-white hover:bg-sky-500/25'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">
                        ⚖️ TSO (TenneT): Fire Emergency mFRRda Reserve (+180 MW)
                      </div>
                      <div className="text-[11px] font-mono text-sky-300">
                        Stops Grid Collapse countdown &amp; restores 50.00 Hz
                      </div>
                    </div>
                    <span className="rounded-lg bg-sky-400 px-2.5 py-1 font-mono text-xs font-extrabold text-slate-950 shrink-0">
                      {tsoBackupFired ? 'Fired ✅' : 'Fire 🚀'}
                    </span>
                  </button>

                  {/* Action for CSP / DSO */}
                  <button
                    onClick={() => {
                      sound.playAuctionClear();
                      setCspImbalanceDispatched(true);
                      setIsGridCollapsed(false);
                      recordActionConsequence(
                        'CSP',
                        '🧲 CSP Aggregator injected +180 MW from Virtual Power Plant batteries into TenneT Imbalance Market!',
                        '+€54,000 Passive Balancing Revenue Earned (@ €300/MWh)',
                        '50.00 Hz Restored · Regional Cables Safe',
                        'Provides fast battery response for TSO while sharing +€12,000 of the imbalance windfall with participating Smart Households!',
                        true
                      );
                    }}
                    disabled={cspImbalanceDispatched}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all flex items-center justify-between ${
                      selectedRole === 'CSP' || selectedRole === 'DSO'
                        ? 'ring-2 ring-teal-400 '
                        : ''
                    }${
                      cspImbalanceDispatched
                        ? 'border-teal-500/40 bg-teal-950/30 text-teal-300'
                        : 'border-teal-400/70 bg-teal-500/15 text-white hover:bg-teal-500/25'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">
                        🧲 CSP / DSO: Dispatch 180 MW VPP Flex Pool
                      </div>
                      <div className="text-[11px] font-mono text-teal-300">
                        Earns €300/MWh (+€54,000) for rescuing 50.00 Hz frequency
                      </div>
                    </div>
                    <span className="rounded-lg bg-teal-400 px-2.5 py-1 font-mono text-xs font-extrabold text-slate-950 shrink-0">
                      {cspImbalanceDispatched ? 'Dispatched ✅' : '+€54,000'}
                    </span>
                  </button>
                </div>

                {/* Interactive Bidirectional Wheel Simulator (< 50Hz Left Spin, 50Hz Balance, > 50Hz Right Spin, or Grid Collapse) */}
                <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-slate-300">
                    🎛️ Test Bidirectional 50.00 Hz Wheel &amp; Grid Collapse Consequence:
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <button
                      onClick={() => {
                        sound.playClick();
                        setIsGridCollapsed(false);
                        setManualSupplyBricks(2);
                        setManualDemandBricks(4);
                        setTsoBackupFired(false);
                        setProducerGasRamped(false);
                        setHouseholdPassiveHelped(false);
                        setCspImbalanceDispatched(false);
                        setCollapseCountdownSec(15);
                      }}
                      className="rounded-lg border border-rose-500/50 bg-rose-500/15 py-2 px-2 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
                    >
                      ↺ Shortage (&lt;50Hz Left)
                    </button>
                    <button
                      onClick={() => {
                        sound.playClick();
                        setIsGridCollapsed(false);
                        setManualSupplyBricks(4);
                        setManualDemandBricks(4);
                        setTsoBackupFired(false);
                        setProducerGasRamped(false);
                        setHouseholdPassiveHelped(false);
                        setCspImbalanceDispatched(false);
                        setCollapseCountdownSec(null);
                      }}
                      className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 py-2 px-2 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      ● 50.00 Hz Balanced
                    </button>
                    <button
                      onClick={() => {
                        sound.playClick();
                        setIsGridCollapsed(false);
                        setManualSupplyBricks(5);
                        setManualDemandBricks(3);
                        setTsoBackupFired(false);
                        setProducerGasRamped(false);
                        setHouseholdPassiveHelped(false);
                        setCspImbalanceDispatched(false);
                        setCollapseCountdownSec(15);
                      }}
                      className="rounded-lg border border-amber-500/50 bg-amber-500/15 py-2 px-2 text-[10px] font-bold text-amber-300 hover:bg-amber-500/25"
                    >
                      ↻ Surplus (&gt;50Hz Right)
                    </button>
                    <button
                      onClick={() => {
                        sound.playAlertWarning();
                        setIsGridCollapsed(true);
                        setCollapseCountdownSec(0);
                        recordActionConsequence(
                          'TSO',
                          '🚨 Simulated TSO Failure to Respond: Frequency dropped below 49.50 Hz -> TOTAL GRID COLLAPSE!',
                          '-€45,000 Blackout Loss Across All Roles',
                          '0.00 Hz · National Blackout',
                          'Demonstrates what happens when TSO & BRP fail to balance the 50 Hz wheel in time!',
                          false
                        );
                      }}
                      className="rounded-lg border border-rose-600 bg-rose-600/30 py-2 px-2 text-[10px] font-extrabold text-white hover:bg-rose-600/50"
                    >
                      💥 Test Blackout
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* CHALLENGE 3: 🔄 INTRADAY MARKET (Dedicated Forecast Repair Page) */}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_3_INTRADAY' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-orange-500/40 bg-[#0B1220] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase text-orange-400">
                    CHALLENGE 3 (UNLOCKED AT LEVEL 3) · INTRADAY CONTINUOUS MARKET (2 HOURS BEFORE DELIVERY)
                  </span>
                  <h2 className="text-lg font-extrabold text-white">
                    Fix the -180 MW Cloud Forecast Hole for €60/MWh Now — Save €43,200 vs Waiting for the 50Hz Imbalance Fine!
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
                    ? `✅ REPAIRED @ €${intradayRepairCostEurMwh}/MWh (SAVED +€${(
                        (300 - intradayRepairCostEurMwh) *
                        180
                      ).toLocaleString()}!)`
                    : '🚨 1 BRICK MISSING (-180 MW UNHEDGED SHORTFALL)'}
                </span>
              </div>

              {/* Visual Ghost Blueprint Illustration (4 Bricks = 720 MW) */}
              <div className="rounded-2xl border border-slate-800 bg-[#070B12] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-200">
                    📐 Afternoon ☀️ Promised E-Program Blueprint (4 Bricks = 720 MW):
                  </span>
                  <span className="font-mono text-amber-300">
                    Unhedged Real-Time Fine = €300/MWh (€54,000) vs Intraday Fix = €50–€80/MWh (€9,000–€14,400)
                  </span>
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
                            setIntradayRepairCostEurMwh(60);
                            if (intradayOrders[0]) {
                              onFillIntradayOrder(intradayOrders[0].id);
                            }
                            recordActionConsequence(
                              selectedRole,
                              'Bought 180 MW CSP Battery Brick on Intraday Swap Board @ €60/MWh (-€10,800).',
                              '+€43,200 Saved (Avoided €54,000 TenneT Imbalance Fine!)',
                              '+180 MW Intraday Hedge · 50.00 Hz Pre-Balanced!',
                              'BRP locks in a balanced E-Program, CSP earns +€10,800 battery revenue, and TSO does not suffer a real-time 50 Hz frequency drop!',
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
                            ? 'MISSING 180 MW BRICK (Tap to Fix & Save €43,200!)'
                            : idx === 3 && intradayHoleRepaired
                            ? 'Hedged via Intraday! (+180 MW)'
                            : 'Delivering Solar Brick (180 MW)'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Intraday Swap Board Cards with Exact € Cost & € Saved */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    id: 'intra-ev',
                    icon: '🏠🚗',
                    providerRole: 'END_USER / SUPPLIER',
                    title: '2,500 Homes Pause Afternoon EVs (180 MW)',
                    priceEurMwh: 50,
                    totalCostEur: 9000,
                    savedEur: 45000,
                  },
                  {
                    id: 'intra-batt',
                    icon: '🧲🔋',
                    providerRole: 'CSP AGGREGATOR',
                    title: 'CSP Virtual Power Plant Battery Brick (180 MW)',
                    priceEurMwh: 60,
                    totalCostEur: 10800,
                    savedEur: 43200,
                  },
                  {
                    id: 'intra-gas',
                    icon: '⚡🔥',
                    providerRole: 'PEER BRP PRODUCER',
                    title: 'Standby Fast Gas CCGT Brick (180 MW)',
                    priceEurMwh: 80,
                    totalCostEur: 14400,
                    savedEur: 39600,
                  },
                ].map((item) => (
                  <button
                    key={item.id}
                    disabled={intradayHoleRepaired}
                    onClick={() => {
                      sound.playAuctionClear();
                      setIntradayHoleRepaired(true);
                      setIntradayRepairCostEurMwh(item.priceEurMwh);
                      if (intradayOrders[0]) {
                        onFillIntradayOrder(intradayOrders[0].id);
                      }
                      recordActionConsequence(
                        selectedRole,
                        `Traded 180 MW on Intraday Swap Board: ${item.title} @ €${item.priceEurMwh}/MWh (-€${item.totalCostEur.toLocaleString()}).`,
                        `+€${item.savedEur.toLocaleString()} Saved vs Real-Time Imbalance Fine!`,
                        `+180 MW Hedged 2h Before Delivery`,
                        `${item.providerRole} earns +€${item.totalCostEur.toLocaleString()}, BRP saves +€${item.savedEur.toLocaleString()}, and TSO's 50.00 Hz wheel stays safe at 50.00 Hz!`,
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
                      <span className="rounded-lg bg-emerald-500 px-2.5 py-1 font-mono text-xs font-extrabold text-slate-950">
                        €{item.priceEurMwh}/MWh (-€{item.totalCostEur.toLocaleString()})
                      </span>
                    </div>
                    <div className="mt-3">
                      <div className="text-[10px] font-mono uppercase text-sky-300">
                        Seller: {item.providerRole}
                      </div>
                      <div className="text-sm font-extrabold text-white mt-0.5">
                        {item.title}
                      </div>
                      <div className="text-xs font-mono font-bold text-emerald-300 mt-1">
                        💰 Saves +€{item.savedEur.toLocaleString()} vs €300/MWh Imbalance Fine!
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Sell Your Own Flexibility on Intraday */}
              <div className="rounded-2xl border border-slate-800 bg-[#070B12] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-extrabold text-white">
                    🔋 Role Action ({activeRoleMeta.shortName}): Sell Your Own Spare Flexibility on Intraday
                  </div>
                  <div className="text-xs text-slate-400">
                    Post a 180 MW flex block on the Intraday Order Book and earn instant cash from short BRPs:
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
                    €{customSpareBrickPrice}/MWh
                  </span>
                  <button
                    disabled={playerPostedBrickSold}
                    onClick={() => {
                      sound.playGopacsMatch();
                      setPlayerPostedBrickSold(true);
                      const earned = customSpareBrickPrice * 180;
                      recordActionConsequence(
                        selectedRole,
                        `${activeRoleMeta.shortName} sold 180 MW of spare flexibility on Intraday @ €${customSpareBrickPrice}/MWh.`,
                        `+€${earned.toLocaleString()} Intraday Revenue Earned!`,
                        `180 MW Flex Delivered`,
                        `Helps unbalanced BRPs close their cloud forecast deficit before real-time delivery begins!`,
                        true
                      );
                    }}
                    className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {playerPostedBrickSold
                      ? 'Sold ✅'
                      : `Sell (+€${(customSpareBrickPrice * 180).toLocaleString()})`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* CHALLENGE 4: 🔌 GRID CONGESTION MARKET (GOPACS Regional Pipes)   */}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_4_CONGESTION' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-rose-500/40 bg-[#0B1220] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase text-rose-400">
                    CHALLENGE 4 (UNLOCKED AT LEVEL 4) · REGIONAL GRID CONGESTION &amp; GOPACS (ΔP_East + ΔP_West = 0 MW)
                  </span>
                  <h2 className="text-lg font-extrabold text-white">
                    East Region Cable Overloaded (5 / 3 Bricks)! Snap Both Ends of the GOPACS Magnet to Save €65,000 Without Tipping the 50Hz Wheel!
                  </h2>
                </div>
                <span
                  className={`rounded-xl px-3 py-1 font-mono text-xs font-extrabold ${
                    gopacsPuzzleSolved
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : spongeSnappedOnEast !== injectorSnappedOnWest
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-500/50 animate-pulse'
                      : 'bg-rose-500/25 text-rose-300 border border-rose-500/50 animate-pulse'
                  }`}
                >
                  {gopacsPuzzleSolved
                    ? `✅ CABLE SAFE (3/3) · 50.00 Hz BALANCED · +€${(
                        dsoGopacsBountyEurMwh * 180
                      ).toLocaleString()} EARNED!`
                    : spongeSnappedOnEast !== injectorSnappedOnWest
                    ? `⚠️ HALF-MAGNET WARNING: 50.00 Hz WHEEL TIPPED (${wheelPhysics.frequencyHz.toFixed(
                        2
                      )} Hz)! SNAP OTHER END!`
                    : '🚨 EAST CABLE OVERLOAD: 5 / 3 BRICKS (900 / 540 MW)!'}
                </span>
              </div>

              {/* Visual Pipe Gauges (East vs West) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* East Pipe Card */}
                {(() => {
                  const baseEast = dsoCbcCapActive ? 4 : 5;
                  const eastBricks = spongeSnappedOnEast ? 3 : baseEast;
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
                          {overloaded ? '🚨💨' : '✅'} Node A: East Region Cable (Gelderland)
                        </span>
                        <span className="font-mono text-xs font-extrabold text-amber-300">
                          {eastBricks} / 3 Bricks ({eastBricks * 180} / 540 MW)
                        </span>
                      </div>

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
                            const nextBounty = dsoGopacsBountyEurMwh + 15;
                            setDsoGopacsBountyEurMwh(nextBounty);
                            if (gopacsRequests[0]) {
                              onBoostGopacsBounty(gopacsRequests[0].id, 15);
                            }
                            recordActionConsequence(
                              'DSO',
                              `DSO boosted East Cable GOPACS spread bounty to €${nextBounty}/MWh.`,
                              `Bounty Pool: €${(nextBounty * 180).toLocaleString()} (Protects €65,000 Substation)`,
                              `Attracts CSP & Household Batteries in East`,
                              `Higher DSO bounty increases CSP's payout and End-User flex bonus for relieving East Cable!`,
                              true
                            );
                          }}
                          className="rounded-full bg-amber-400 px-2.5 py-1 font-mono text-[11px] font-extrabold text-slate-950 shadow"
                        >
                          🪙 Bounty: €{dsoGopacsBountyEurMwh}/MWh (+Boost)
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
                            recordActionConsequence(
                              selectedRole,
                              `Balanced GOPACS Pair Matched! -360 MW East + 360 MW West = 0 MW National Imbalance.`,
                              `+€${(dsoGopacsBountyEurMwh * 180).toLocaleString()} GOPACS Bounty Earned · +€65,000 Outage Saved!`,
                              `East Cable: 3/3 SAFE · National Frequency: 50.00 Hz`,
                              `DSO's East transformer is saved from burnout, CSP & Consumers earn the bounty, and TSO's 50.00 Hz wheel stays perfectly balanced!`,
                              true
                            );
                          } else {
                            setGopacsPuzzleSolved(false);
                            recordActionConsequence(
                              selectedRole,
                              next
                                ? `Snapped Blue Sponge on East Cable (-2 Bricks removed), but West counter-leg is not snapped yet!`
                                : `Removed Blue Sponge from East Cable.`,
                              `⚠️ Unbalanced Redispatch (-€18,000 TSO Imbalance Risk)`,
                              `East Cable Safe, but TSO 50Hz Wheel Tilted!`,
                              `Cutting power in East without injecting replacement power in West creates a national MW imbalance on TSO's 50 Hz wheel! Snap the Orange Injector on West!`,
                              false
                            );
                          }
                        }}
                        className={`w-full rounded-xl py-2.5 text-xs font-extrabold transition-all ${
                          spongeSnappedOnEast
                            ? 'bg-sky-500 text-slate-950 shadow'
                            : 'border border-sky-400/60 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                        }`}
                      >
                        {spongeSnappedOnEast
                          ? '🔵 Leg A Active: East Load Reduced (-2 Bricks / -360 MW) ✅'
                          : '🔵 Step 1 (Leg A): Reduce Overloaded East Flow (-2 Bricks)'}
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
                          🏙️ Node B: West Region Cable (Randstad Safe Zone)
                        </span>
                        <span className="font-mono text-xs font-extrabold text-sky-300">
                          {westBricks} / 3 Bricks ({westBricks * 180} / 540 MW)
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
                          Spare Cable Room: +2 Bricks (+360 MW)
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
                            recordActionConsequence(
                              selectedRole,
                              `Balanced GOPACS Pair Matched! -360 MW East + 360 MW West = 0 MW National Imbalance.`,
                              `+€${(dsoGopacsBountyEurMwh * 180).toLocaleString()} GOPACS Bounty Earned · +€65,000 Outage Saved!`,
                              `East & West Cables: 3/3 SAFE · 50.00 Hz Flat!`,
                              `DSO's East transformer is saved, CSP & Consumers earn +€${(
                                dsoGopacsBountyEurMwh * 180
                              ).toLocaleString()}, and TSO's 50.00 Hz wheel stays locked at 50.00 Hz!`,
                              true
                            );
                          } else {
                            setGopacsPuzzleSolved(false);
                            recordActionConsequence(
                              selectedRole,
                              next
                                ? `Snapped Orange Injector on West Cable (+2 Bricks), but East Sponge is not snapped yet!`
                                : `Removed Orange Injector from West Cable.`,
                              `⚠️ Unbalanced Redispatch`,
                              `TSO 50Hz Wheel Tilted (${wheelPhysics.frequencyHz.toFixed(2)} Hz)`,
                              `Injecting power in West without cutting equal power in East pushes TSO's national 50.00 Hz wheel out of balance!`,
                              false
                            );
                          }
                        }}
                        className={`w-full rounded-xl py-2.5 text-xs font-extrabold transition-all ${
                          injectorSnappedOnWest
                            ? 'bg-amber-500 text-slate-950 shadow'
                            : 'border border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                        }`}
                      >
                        {injectorSnappedOnWest
                          ? '🟠 Leg B Active: West Counter-Injection (+2 Bricks / +360 MW) ✅'
                          : '🟠 Step 2 (Leg B): Inject Counter-Power in Safe West (+2 Bricks)'}
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* CHALLENGE 5: 🏆 DAILY SETTLEMENT, MONEY SAVED & CONSEQUENCES     */}
        {/* ================================================================ */}
        {activeMarketPage === 'MARKET_5_SUMMARY' && (
          <div className="max-w-4xl mx-auto rounded-2xl border border-amber-400/50 bg-[#0B1220] p-6 space-y-5 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono font-bold uppercase text-amber-400">
                  LEVEL {learningLevel} SETTLEMENT RECEIPT · {activeRoleMeta.fullName}
                </div>
                <h2 className="text-2xl font-extrabold text-white mt-0.5">
                  Your Financial Savings (€), Grid Impact &amp; Role Consequences
                </h2>
              </div>
              <div className="text-3xl">⭐⭐⭐</div>
            </div>

            {/* 4 Market Challenges Outcome Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3.5">
                <div className="text-xs font-mono font-bold text-emerald-400">
                  1. Day-Ahead &amp; 17.25 kW Cap
                </div>
                <div className="text-base font-mono font-extrabold text-white mt-1">
                  {householdFinancials.moneySavedEur >= 0 ? '+' : ''}€
                  {householdFinancials.moneySavedEur.toFixed(2)}/home Saved
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  2,500 Homes: +€{householdFinancials.clusterMoneySavedEur.toLocaleString()}/day
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3.5">
                <div className="text-xs font-mono font-bold text-sky-400">
                  2. 50.00 Hz Imbalance Wheel
                </div>
                <div
                  className={`text-base font-mono font-extrabold mt-1 ${
                    wheelPhysics.isBalanced ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isGridCollapsed
                    ? '0.00 Hz COLLAPSED'
                    : `${wheelPhysics.frequencyHz.toFixed(2)} Hz`}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {wheelPhysics.isBalanced
                    ? '+€250,000 Blackout Avoided'
                    : '-€45,000 Imbalance / Blackout Loss'}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3.5">
                <div className="text-xs font-mono font-bold text-orange-400">
                  3. Intraday Forecast Fix
                </div>
                <div className="text-base font-mono font-extrabold text-white mt-1">
                  {learningLevel < 3
                    ? 'Unlocks at Lv.3'
                    : intradayHoleRepaired
                    ? `+€${((300 - intradayRepairCostEurMwh) * 180).toLocaleString()} Saved`
                    : '-€54,000 Fine'}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {intradayHoleRepaired
                    ? `Fixed 180 MW hole @ €${intradayRepairCostEurMwh}/MWh`
                    : '2-hour ahead cloud radar'}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#070B12] p-3.5">
                <div className="text-xs font-mono font-bold text-rose-400">
                  4. GOPACS Grid Congestion
                </div>
                <div className="text-base font-mono font-extrabold text-white mt-1">
                  {learningLevel < 4
                    ? 'Unlocks at Lv.4'
                    : gopacsPuzzleSolved
                    ? `+€${(dsoGopacsBountyEurMwh * 180).toLocaleString()} Bounty`
                    : 'East Cable 167%'}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {gopacsPuzzleSolved
                    ? '+€65,000 Substation Saved'
                    : 'ΔP_East + ΔP_West = 0 MW'}
                </div>
              </div>
            </div>

            {/* All 6 Roles Consequence Summary Table */}
            <div className="rounded-xl border border-slate-800 bg-[#070B12] p-4 space-y-2.5">
              <div className="text-xs font-mono font-extrabold uppercase text-sky-400">
                How Each Party&apos;s Actions Influenced the Other Roles Today:
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {(Object.keys(ROLE_META) as PlayerRole[]).map((rId) => {
                  const rm = ROLE_META[rId];
                  const isMe = rId === selectedRole;
                  return (
                    <div
                      key={rId}
                      className={`rounded-lg border p-2.5 flex items-start gap-2.5 ${
                        isMe
                          ? 'border-emerald-400 bg-emerald-500/10'
                          : 'border-slate-800 bg-slate-900/60'
                      }`}
                    >
                      <span className="text-lg">{rm.icon}</span>
                      <div>
                        <div className="font-extrabold text-white">
                          {rm.shortName} {isMe ? '(YOU)' : ''}
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5">
                          {rId === 'END_USER' &&
                            `Saved €${householdFinancials.moneySavedEur.toFixed(
                              2
                            )}/home (+€${householdFinancials.clusterMoneySavedEur.toLocaleString()} cluster) while respecting the ${fuseLimitKw} kW fuse cap.`}
                          {rId === 'SUPPLIER' &&
                            `Smart-shift bonus (€${supplierSmartShiftBonusEur}) & ${supplierDayAheadHedgePct}% hedge protected retail margin against €185/MWh evening spikes.`}
                          {rId === 'BRP' &&
                            (intradayHoleRepaired || producerGasRamped
                              ? 'Balanced E-Program and avoided €54,000 TenneT imbalance penalty!'
                              : 'Unhedged solar cloud shortfall drained TSO 50.00 Hz frequency.')}
                          {rId === 'TSO' &&
                            (wheelPhysics.isBalanced
                              ? 'Kept 50.00 Hz Wheel balanced and prevented a €250,000 National Blackout!'
                              : 'Frequency drifted from 50.00 Hz — activate aFRR/mFRRda reserves faster!')}
                          {rId === 'DSO' &&
                            (gopacsPuzzleSolved || dsoCbcCapActive
                              ? 'Protected East Gelderland substation (+€65,000 outage avoided).'
                              : 'East Cable overloaded >100% during afternoon solar + EV peak.')}
                          {rId === 'CSP' &&
                            `Earned flex arbitrage by bridging Household batteries, BRP Intraday, and DSO GOPACS!`}
                        </div>
                      </div>
                    </div>
                  );
                })}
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
                  <span>Unlock Level {learningLevel + 1} (Add Next Market Challenge) →</span>
                </button>
              ) : (
                <button
                  onClick={onSwitchToProMode}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-amber-400 px-6 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:brightness-110"
                >
                  <span>Open Full 8-Block Pro Simulator →</span>
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
