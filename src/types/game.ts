export type GameScreenState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'CENTRAL_SCREEN'
  | 'PAUSED'
  | 'ROUND_SUMMARY'
  | 'GAME_OVER';


export type PlayerRole =
  | 'END_USER'
  | 'SUPPLIER'
  | 'CSP'
  | 'BRP'
  | 'DSO'
  | 'TSO';

export type DifficultyLevel = 1 | 2 | 3;

export type GamePhase =
  | 'PHASE_1_CONTRACTING'
  | 'PHASE_2_DAY_AHEAD'
  | 'PHASE_3_INTRADAY_GOPACS'
  | 'PHASE_4_REALTIME'
  | 'PHASE_5_SETTLEMENT';

export type GridNodeId = 'NODE_NORTH' | 'NODE_EAST' | 'NODE_WEST' | 'NODE_PORT';

export type RegulationState = -1 | 1 | 2;

export type RetailContractType = 'FIXED' | 'DYNAMIC' | 'HYBRID_CSP';

export type BatteryMode = 'IDLE' | 'CHARGE' | 'DISCHARGE' | 'AUTO_SELF';

export type EvMode = 'AWAY' | 'IDLE' | 'CHARGE_11KW' | 'V2G_DISCHARGE_11KW';

export interface DifficultyConfig {
  level: DifficultyLevel;
  name: string;
  subtitle: string;
  targetAudience: string;
  timeBlocksCount: 4 | 8;
  weatherUncertaintyPct: number;
  skipPhase3IntradayGopacs: boolean;
  allowRegeltoestand2: boolean;
  coachHintsEnabled: boolean;
  unplannedOutagesEnabled: boolean;
  description: string;
}

export interface MultiplayerSeat {
  seatId: string;
  role: PlayerRole;
  label: string;
  region: string;
  isHuman: boolean;
  playerName: string;
  ready: boolean;
  kpiScore: number;
  netProfitEur: number;
}

export interface MultiplayerPreset {
  id: string;
  playerCountLabel: string;
  playerCountNumeric: number;
  modeName: string;
  humanRolesSummary: string;
  cpuRolesSummary: string;
  coreDynamic: string;
  humanSeatIds: string[];
}

export interface CauseEffectTickerItem {
  id: string;
  time: string;
  actor: string;
  role: PlayerRole | 'SYSTEM';
  actionText: string;
  nodeImpactText: string;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';
}

export interface TimeBlockInfo {
  index: number;
  label: string;
  shortLabel: string;
  easyGroupIndex: number; // 0..3 for Level 1 (4 blocks/day)
  easyGroupLabel: string;
  periodName: string;
  isNight: boolean;
  isSolarPeak: boolean;
  isEveningPeak: boolean;
  evAway: boolean;
  baseHouseLoadKw: number; // Base household load before controllable assets
  ambientTempDropC: number; // Heat loss per 3h block if heat pump is OFF
}

export interface WeatherScenario {
  dayNumber: number;
  title: string;
  dutchSubtitle: string;
  description: string;
  forecastWindPct: number;
  forecastWindUncertainty: number;
  forecastSunPct: number;
  forecastSunUncertainty: number;
  intradayEventTitle: string;
  intradayEventDescription: string;
  unplannedOutageTitle?: string;
  unplannedOutageMw?: number;
  // 8 blocks multipliers (0.0 to 1.2)
  solarProfile: number[];
  windProfile: number[];
  actualSolarProfile: number[];
  actualWindProfile: number[];
  ambientOutdoorTempC: number;
}

export interface RetailContractOffer {
  id: RetailContractType;
  supplierName: string;
  badgeTitle: string;
  importRateEurPerKwh: number; // For fixed; for dynamic it's markup over EPEX
  isDynamic: boolean;
  dynamicMarkupEurPerKwh: number;
  exportBaseEurPerKwh: number;
  solarPenaltyEurPerKwh: number; // Terugleverkosten on Fixed
  energyTaxEurPerKwh: number; // 0.13 €/kWh Energiebelasting
  cspDailyBonusEur: number;
  cspControlsHalfBattery: boolean;
  description: string;
}

export interface HemsBlockSchedule {
  blockIndex: number;
  solarCurtail: boolean; // false = Auto-Export, true = Curtail Inverter
  batteryMode: BatteryMode;
  evMode: EvMode;
  heatPumpOn: boolean;
  laundryOn: boolean;
}

export interface HemsSimulatedBlockResult {
  blockIndex: number;
  solarGenKw: number;
  batteryKw: number; // + charge, - discharge (actual after 17.25 kW house cap)
  evKw: number; // + charge, - V2G discharge (actual after 17.25 kW house cap)
  requestedEvKw?: number; // raw requested EV kW before 17.25 kW cap
  requestedBatteryKw?: number; // raw requested Battery kW before 17.25 kW cap
  isChargingThrottled?: boolean; // true when total load was capped at fuseLimitKw (17.25 kW), reducing charging speed
  heatPumpKw: number; // +4 kW when ON
  laundryKw: number; // +3 kW when ON
  baseLoadKw: number;
  netGridKw: number; // + import, - export (household kW, strictly capped at <= fuseLimitKw)
  macroClusterMw: number; // P_Grid_Node_Impact(MW) = (P_Household(kW) * 2500) / 1000
  absLoadKw: number; // |netGridKw| compared against 17.25 kW (3x25A fuse)
  fuseStatus: 'SAFE' | 'WARNING' | 'OVERLOAD';
  fuseTripped: boolean;
  batterySocPct: number;
  evSocPct: number;
  indoorTempC: number;
  epexPriceEurMwh: number;
  blockCostEur: number; // positive = cost, negative = revenue
  coachRecommended?: boolean;
  coachHintText?: string;
}

export interface RegionalNodeState {
  id: GridNodeId;
  name: string;
  dutchRegion: string;
  character: string;
  thermalLimitMw: number; // C_max e.g. 500 MW
  scheduledFlowMw: number[]; // 8 blocks net flow (+ export to TSO, - import from TSO)
  actualFlowMw: number[]; // after GOPACS, intraday & M_scale=2500 household cluster impact
  gopacsSolvedMw: number[]; // MW relieved via GOPACS
  cbcCappedMw: number; // Pre-round Capacity Limiting Contract MW
  transformerTrippedBlocks: boolean[]; // If load > 110% in Phase 4
  waitingListConnections: number;
  upgradeLevel: number;
}

export interface GopacsRequest {
  id: string;
  nodeId: GridNodeId;
  nodeName: string;
  blockIndex: number;
  blockLabel: string;
  direction: 'REDUCE_GENERATION_OR_INCREASE_LOAD' | 'REDUCE_LOAD_OR_INCREASE_GENERATION';
  requiredMw: number;
  remainingMw: number;
  maxSpreadEurMwh: number;
  dsoOperator: 'Liander' | 'Enexis' | 'Stedin';
  solvedByPlayer: boolean;
  solvedByCpu: boolean;
}

export interface EpexBid {
  id: string;
  owner: string;
  isPlayer: boolean;
  type: 'SUPPLY' | 'DEMAND';
  blockIndex: number;
  volumeMw: number;
  priceEurMwh: number;
  assetLabel: string;
  clearedMw?: number;
}

export interface IntradayOrder {
  id: string;
  owner: string;
  isPlayer: boolean;
  side: 'BUY' | 'SELL';
  blockIndex: number;
  volumeMw: number;
  priceEurMwh: number;
  nodeId: GridNodeId;
  filled: boolean;
}

export interface MarketFeedItem {
  id: string;
  timestamp: string;
  phase: GamePhase;
  actor: string;
  role: PlayerRole | 'SYSTEM';
  message: string;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';
}

export interface SupplierState {
  fixedRateEurKwh: number;
  dynamicMarkupEurKwh: number;
  terugleverKostenEurKwh: number;
  activeHouseholds: number; // Out of 100,000 in region
  marketSharePct: number;
  otcHedgedMwPerBlock: number; // Bilateral PPA volume locked in Phase 1
  epexPurchasedMw: number[]; // 8 blocks
}

export interface CspFleetNodePool {
  nodeId: GridNodeId;
  nodeName: string;
  availableChargeMw: number;
  availableDischargeMw: number;
  socPct: number;
  dispatchedMwByBlock: number[]; // + charge, - discharge
}

export interface BrpPortfolioState {
  offshoreWindCapacityMw: number;
  gasCcgtCapacityMw: number;
  solarParkCapacityMw: number;
  wholesaleCustomerDemandMw: number[]; // 8 blocks
  eProgramMw: number[]; // Locked scheduled net position per block
  dayAheadClearedMw: number[]; // Volume cleared on EPEX per block
  intradayNetMw: number[]; // Volume traded in Phase 3
  liveOverrideMw: number; // -50 to +50 MW gas/battery slider in Phase 4
}

export interface TsoReserveState {
  procuredFcrMw: number;
  procuredAfrrMw: number;
  reserveBudgetSpentEur: number;
  regulatedBudgetLimitEur: number;
  autoAfrrEnabled: boolean;
  manualMfrrdaActivatedMw: number;
  systemFrequencyHz: number;
  currentRegulationState: RegulationState;
  liveImbalancePriceEurMwh: number;
  liveSystemImbalanceMw: number;
}

export interface RoundSettlementSummary {
  dayNumber: number;
  role: PlayerRole;
  grossRevenueEur: number;
  grossCostsEur: number;
  taxesAndPenaltiesEur: number;
  flexAndGopacsBonusEur: number;
  netCashflowEur: number;
  kpiScore: number; // 0 to 100
  kpiPassed: boolean;
  kpiFormulaExplanation: string;
  batteryCyclesThisRound: number;
  batteryDegradationPct: number;
  degradationKpiImpact: number;
  kpiBreakdown: {
    label: string;
    valueText: string;
    targetText: string;
    status: 'PASS' | 'WARN' | 'FAIL';
  }[];
  leaderboard: {
    seatId?: string;
    name: string;
    role: PlayerRole;
    isPlayer: boolean;
    isHumanSeat?: boolean;
    kpiScore: number;
    netProfitEur: number;
  }[];
}

export interface HistoricalDayPerformance {
  dayLabel: string;
  dayNumber: number;
  scenarioTitle: string;
  role: PlayerRole;
  netCashflowEur: number;
  kpiScore: number;
  isSimulatedBaseline?: boolean;
}

