import React, { useState } from 'react';
import {
  Battery,
  Car,
  Flame,
  Sun,
  Shirt,
  AlertTriangle,
  CheckCircle2,
  Sliders,
  ArrowLeftRight,
  TrendingUp,
  ShieldCheck,
  Gauge,
  Zap,
  Plus,
  Lightbulb,
  HelpCircle,
} from 'lucide-react';
import {
  BatteryMode,
  BrpPortfolioState,
  CspFleetNodePool,
  DifficultyLevel,
  EpexBid,
  EvMode,
  GamePhase,
  GridNodeId,
  GopacsRequest,
  HemsBlockSchedule,
  HemsSimulatedBlockResult,
  IntradayOrder,
  PlayerRole,
  RegionalNodeState,
  RetailContractType,
  SupplierState,
  TsoReserveState,
  WeatherScenario,
} from '../types/game';
import {
  DIFFICULTY_CONFIGS,
  M_SCALE_HOUSEHOLDS,
  RETAIL_CONTRACT_OFFERS,
  ROLE_DEFINITIONS,
  TIME_BLOCKS,
  validateGopacsPairedOrder,
} from '../engine/marketEngine';

interface RoleWorkspacesProps {
  role: PlayerRole;
  difficulty: DifficultyLevel;
  phase: GamePhase;
  scenario: WeatherScenario;
  activeBlockIndex: number;
  onSelectBlock: (index: number) => void;
  epexPrices: number[];
  // End User props
  contractType: RetailContractType;
  onSelectContract: (type: RetailContractType) => void;
  hemsSchedule: HemsBlockSchedule[];
  onUpdateHemsBlock: (blockIndex: number, patch: Partial<HemsBlockSchedule>) => void;
  onAutoOptimizeHems: () => void;
  hemsResults: HemsSimulatedBlockResult[];
  fuseLimitKw: number;
  batteryCapacityKwh: number;
  smartLoadBalancer: boolean;
  onToggleSmartLoadBalancer: () => void;
  dsoFlexAlertActive: boolean;
  acceptedDsoFlexBonus: boolean;
  onAcceptDsoFlexBonus: () => void;
  // Supplier props
  supplierState: SupplierState;
  onUpdateSupplier: (patch: Partial<SupplierState>) => void;
  // CSP props
  cspFleet: CspFleetNodePool[];
  gopacsRequests: GopacsRequest[];
  onSolveGopacsRequest: (reqId: string, counterNodeId: GridNodeId) => void;
  // BRP props
  brpState: BrpPortfolioState;
  onUpdateBrp: (patch: Partial<BrpPortfolioState>) => void;
  playerEpexBids: EpexBid[];
  onAddEpexBid: (bid: Omit<EpexBid, 'id'>) => void;
  intradayOrders: IntradayOrder[];
  onFillIntradayOrder: (orderId: string) => void;
  // DSO props
  nodes: RegionalNodeState[];
  selectedNodeId: GridNodeId;
  onSelectNode: (nodeId: GridNodeId) => void;
  onBoostGopacsBounty: (reqId: string, extraEur: number) => void;
  onIssueCbcContract: (nodeId: GridNodeId) => void;
  onUpgradeTransformer: (nodeId: GridNodeId) => void;
  // TSO props
  tsoState: TsoReserveState;
  onUpdateTso: (patch: Partial<TsoReserveState>) => void;
}

const BATTERY_CYCLE: BatteryMode[] = ['IDLE', 'CHARGE', 'DISCHARGE', 'AUTO_SELF'];
const EV_CYCLE: EvMode[] = ['IDLE', 'CHARGE_11KW', 'V2G_DISCHARGE_11KW'];

export const RoleWorkspaces: React.FC<RoleWorkspacesProps> = (props) => {
  const {
    role,
    difficulty,
    phase,
    scenario,
    activeBlockIndex,
    onSelectBlock,
    epexPrices,
    contractType,
    onSelectContract,
    hemsSchedule,
    onUpdateHemsBlock,
    onAutoOptimizeHems,
    hemsResults,
    fuseLimitKw,
    batteryCapacityKwh,
    smartLoadBalancer,
    onToggleSmartLoadBalancer,
    dsoFlexAlertActive,
    acceptedDsoFlexBonus,
    onAcceptDsoFlexBonus,
    supplierState,
    onUpdateSupplier,
    cspFleet,
    gopacsRequests,
    onSolveGopacsRequest,
    brpState,
    onUpdateBrp,
    playerEpexBids,
    onAddEpexBid,
    intradayOrders,
    onFillIntradayOrder,
    nodes,
    selectedNodeId,
    onSelectNode,
    onBoostGopacsBounty,
    onIssueCbcContract,
    onUpgradeTransformer,
    tsoState,
    onUpdateTso,
  } = props;

  const [counterNodeId, setCounterNodeId] = useState<GridNodeId>('NODE_WEST');
  const [bidType, setBidType] = useState<'SUPPLY' | 'DEMAND'>('SUPPLY');
  const [bidVolumeMw, setBidVolumeMw] = useState<number>(50);
  const [bidPriceEur, setBidPriceEur] = useState<number>(65);
  const [showActionGuide, setShowActionGuide] = useState<boolean>(difficulty === 1);

  const roleDef = ROLE_DEFINITIONS.find((r) => r.id === role) || ROLE_DEFINITIONS[0];
  const diffConfig = DIFFICULTY_CONFIGS[difficulty];

  // Shared Action -> Consequence Guide Banner
  const renderActionExpectationGuide = () => (
    <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
          <HelpCircle className="h-4 w-4 shrink-0" />
          <span>
            Role Action → Consequence Guide ({roleDef.title} · {diffConfig.name})
          </span>
        </div>
        <button
          onClick={() => setShowActionGuide((s) => !s)}
          className="text-xs font-semibold text-slate-300 hover:text-white underline"
        >
          {showActionGuide ? 'Hide Walkthrough' : 'Show Action & Outcome Walkthrough'}
        </button>
      </div>

      {showActionGuide && (
        <div className="mt-3 pt-3 border-t border-slate-800 space-y-3 text-xs">
          <p className="text-slate-300">{roleDef.actionGuide.identity}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {roleDef.actionGuide.decisions.map((dec, idx) => (
              <div
                key={idx}
                className="rounded border border-slate-800 bg-[#0B0F17] p-2.5 space-y-1"
              >
                <div className="font-bold text-white">{dec.title}</div>
                <div className="text-slate-300">
                  <strong className="text-sky-400">Action:</strong> {dec.action}
                </div>
                <div className="text-slate-400">
                  <strong className="text-emerald-400">Expected Outcome:</strong>{' '}
                  {dec.expectedOutcome}
                </div>
              </div>
            ))}
          </div>
          {roleDef.actionGuide.concreteWalkthrough && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="rounded border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-200">
                {roleDef.actionGuide.concreteWalkthrough.badAction}
              </div>
              <div className="rounded border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-emerald-200">
                {roleDef.actionGuide.concreteWalkthrough.goodAction}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  // ============================================================================
  // 1. END USER WORKSPACE ("De Slimme Prosumer" + M_scale=2500 Homes)
  // ============================================================================
  if (role === 'END_USER') {
    const morningEvSoc = hemsResults[1]?.evSocPct ?? 0;
    const minTemp = Math.min(...hemsResults.map((r) => r.indoorTempC));
    const maxPeakKw = Math.max(...hemsResults.map((r) => r.absLoadKw));
    const totalProjectedCost = hemsResults.reduce((acc, r) => acc + r.blockCostEur, 0);

    // Find cheapest block for Smart Assistant Coach Hint banner
    let cheapestIdx = 0;
    epexPrices.forEach((p, idx) => {
      if (p < epexPrices[cheapestIdx]) cheapestIdx = idx;
    });

    // On Level 1 (Starter/Trainee), display 4 grouped time blocks (or all 8 on Lv.2/3)
    const visibleBlockIndices =
      difficulty === 1 ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6, 7];

    const handleBlockUpdateWithEasySync = (
      idx: number,
      patch: Partial<HemsBlockSchedule>
    ) => {
      onUpdateHemsBlock(idx, patch);
      if (difficulty === 1 && idx + 1 < 8) {
        onUpdateHemsBlock(idx + 1, patch);
      }
    };

    return (
      <div className="space-y-4">
        {renderActionExpectationGuide()}

        {/* Level 1 & Level 2 Smart Assistant ("Coach Hints") */}
        {diffConfig.coachHintsEnabled && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-emerald-300">
              <Lightbulb className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>
                <strong>Smart Assistant Coach Hint:</strong> Electricity is cheapest in Block{' '}
                <strong>{TIME_BLOCKS[cheapestIdx].label}</strong> ({epexPrices[cheapestIdx]} €/MWh)!
                Green-highlighted columns show where to schedule EV charging, Battery Charge, and Laundry to save €4.50+ today.
              </span>
            </div>
            <span className="font-mono text-[11px] text-emerald-400">
              M_scale = {M_SCALE_HOUSEHOLDS.toLocaleString()} Homes
            </span>
          </div>
        )}

        {/* Phase 3 Urgent DSO Congestion Alert Banner */}
        {(phase === 'PHASE_3_INTRADAY_GOPACS' || dsoFlexAlertActive) &&
          !acceptedDsoFlexBonus &&
          difficulty > 1 && (
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 rounded-lg border border-amber-500/60 bg-amber-500/10 px-4 py-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-amber-300">
                    URGENT FLEX REQUEST FROM CSP / DSO LIANDER (18:00 – 21:00)
                  </div>
                  <p className="text-xs text-slate-300">
                    Wijktransformator Duiven-Zuid (Gelderland) is overloading at 135%! Reduce your home import below 2.0 kW (or discharge your Battery/EV) in Block 18–21 to earn a guaranteed <strong>+€12.50 Congestion Bonus</strong> (relieves 35 MW across your 2,500-home cluster!).
                  </p>
                </div>
              </div>
              <button
                onClick={onAcceptDsoFlexBonus}
                className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                Accept &amp; Auto-Adjust (+€12.50)
              </button>
            </div>
          )}

        {acceptedDsoFlexBonus && (
          <div className="flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-300">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4" />
              DSO Congestion Flex Active: Block 18–21 scheduled to discharge battery &amp; cap load (+€12.50 bonus locked).
            </span>
            <span className="font-mono font-bold">+€12.50</span>
          </div>
        )}

        {/* Retail Contract Selector */}
        <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                1. Retail Energy Contract Marketplace (Post-Salderingsregeling Rules)
              </h3>
              <p className="text-xs text-slate-400">
                All contracts include €0.13/kWh Energy Tax (Energiebelasting) on imports.{' '}
                {difficulty === 1
                  ? 'Starter Mode: Solar export penalties are waived!'
                  : 'Watch out for Terugleverkosten on Fixed or negative EPEX prices on Dynamic!'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onToggleSmartLoadBalancer}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  smartLoadBalancer
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                3×25A Load Balancer: {smartLoadBalancer ? 'ACTIVE' : 'OFF'}
              </button>
              <button
                onClick={onAutoOptimizeHems}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0"
              >
                Auto-Optimize HEMS Schedule
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {RETAIL_CONTRACT_OFFERS.map((offer) => {
              const selected = contractType === offer.id;
              return (
                <button
                  key={offer.id}
                  onClick={() => onSelectContract(offer.id)}
                  className={`text-left rounded-lg border p-3 transition-all flex flex-col justify-between ${
                    selected
                      ? 'border-sky-400 bg-sky-500/10'
                      : 'border-slate-800 bg-[#0B0F17] hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-white">{offer.supplierName}</span>
                      <span className="text-[11px] font-mono text-sky-400">{offer.badgeTitle}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px] font-mono text-slate-300 my-2 bg-slate-900/70 p-2 rounded">
                      <div>
                        Import:{' '}
                        {offer.isDynamic
                          ? `EPEX + €${offer.dynamicMarkupEurPerKwh.toFixed(2)}`
                          : `€${offer.importRateEurPerKwh.toFixed(2)}/kWh`}
                      </div>
                      <div>
                        Export:{' '}
                        {offer.isDynamic
                          ? 'EPEX Spot'
                          : `€${offer.exportBaseEurPerKwh.toFixed(2)}/kWh`}
                      </div>
                      <div
                        className={
                          offer.solarPenaltyEurPerKwh > 0 && difficulty > 1
                            ? 'text-rose-400'
                            : 'text-emerald-400'
                        }
                      >
                        Solar Penalty:{' '}
                        {offer.solarPenaltyEurPerKwh > 0 && difficulty > 1
                          ? `-€${offer.solarPenaltyEurPerKwh.toFixed(2)}/kWh`
                          : 'NONE'}
                      </div>
                      <div className="text-amber-300">
                        CSP Bonus: {offer.cspDailyBonusEur > 0 ? `+€${offer.cspDailyBonusEur}/d` : '€0'}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">{offer.description}</p>
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold">
                    <span className={selected ? 'text-sky-300' : 'text-slate-500'}>
                      {selected ? '✓ Active Contract' : 'Click to Select Contract'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Interactive Smart Home HEMS Gantt Scheduler (4 Blocks on Level 1, 8 Blocks on Level 2/3) */}
        <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                2. Home Energy Management System (HEMS) — {difficulty === 1 ? '4-Block Starter' : '8-Block'} Gantt Scheduler
              </h3>
              <p className="text-xs text-slate-400">
                Personal View shows 1 Household (kW &amp; €); Central Grid Engine multiplies by{' '}
                <strong>M_scale = 2,500 homes</strong> (11 kW EV = 27.5 MW on Node East!).
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono">
              <span>
                EV 06:00:{' '}
                <strong className={morningEvSoc >= 80 ? 'text-emerald-400' : 'text-rose-400'}>
                  {morningEvSoc}%
                </strong>
              </span>
              <span>
                Min Temp:{' '}
                <strong className={minTemp >= 19 ? 'text-emerald-400' : 'text-rose-400'}>
                  {minTemp.toFixed(1)}°C
                </strong>
              </span>
              <span>
                Max Fuse:{' '}
                <strong className={maxPeakKw <= fuseLimitKw ? 'text-emerald-400' : 'text-rose-400'}>
                  {maxPeakKw.toFixed(1)}/{fuseLimitKw} kW
                </strong>
              </span>
              <span>
                Est. Net Bill:{' '}
                <strong className={totalProjectedCost <= 0 ? 'text-emerald-400' : 'text-amber-300'}>
                  {totalProjectedCost <= 0
                    ? `+€${Math.abs(totalProjectedCost).toFixed(2)} Profit`
                    : `-€${totalProjectedCost.toFixed(2)} Cost`}
                </strong>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 px-2 text-left font-sans font-semibold w-44">
                    Controllable Home Asset
                  </th>
                  {visibleBlockIndices.map((i) => {
                    const b = TIME_BLOCKS[i];
                    const price = epexPrices[i];
                    const isActive = activeBlockIndex === i;
                    const isCoachRecommended =
                      diffConfig.coachHintsEnabled && hemsResults[i]?.coachRecommended;
                    return (
                      <th
                        key={b.index}
                        onClick={() => onSelectBlock(i)}
                        className={`py-2 px-1.5 text-center cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-sky-500/15 text-white'
                            : isCoachRecommended
                            ? 'bg-emerald-500/10 border-t-2 border-emerald-400'
                            : 'hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="text-[11px] font-bold">
                          {difficulty === 1 ? b.easyGroupLabel : b.shortLabel}
                        </div>
                        <div
                          className={`text-[10px] ${
                            price < 0
                              ? 'text-emerald-400 font-bold'
                              : price > 140
                              ? 'text-rose-400 font-bold'
                              : 'text-slate-400'
                          }`}
                        >
                          {price} €/MWh
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {/* Asset 1: Rooftop Solar PV (8 kWp) */}
                <tr>
                  <td className="py-2.5 px-2 font-sans">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <Sun className="h-4 w-4 text-amber-400 shrink-0" />
                      <span>Solar PV (8 kWp)</span>
                    </div>
                    <div className="text-[11px] text-slate-400">Export vs Curtail</div>
                  </td>
                  {visibleBlockIndices.map((i) => {
                    const s = hemsSchedule[i];
                    const genKw = hemsResults[i]?.solarGenKw ?? 0;
                    const rawPotential = Number((8.0 * scenario.solarProfile[i]).toFixed(1));
                    return (
                      <td key={i} className="p-1 text-center">
                        <button
                          onClick={() =>
                            handleBlockUpdateWithEasySync(i, {
                              solarCurtail: !s.solarCurtail,
                            })
                          }
                          className={`w-full rounded py-1.5 px-1 text-[11px] font-semibold transition-colors ${
                            s.solarCurtail
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : rawPotential > 0
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-slate-900 text-slate-500 border border-slate-800'
                          }`}
                        >
                          <div>{s.solarCurtail ? 'CURTAILED' : 'AUTO-PV'}</div>
                          <div className="text-[10px] opacity-80">-{genKw.toFixed(1)} kW</div>
                        </button>
                      </td>
                    );
                  })}
                </tr>

                {/* Asset 2: Home Battery (15 kWh / 5 kW) */}
                <tr>
                  <td className="py-2.5 px-2 font-sans">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <Battery className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>Battery ({batteryCapacityKwh} kWh)</span>
                    </div>
                    <div className="text-[11px] text-slate-400">Click to cycle 4 modes</div>
                  </td>
                  {visibleBlockIndices.map((i) => {
                    const s = hemsSchedule[i];
                    const res = hemsResults[i];
                    const nextMode =
                      BATTERY_CYCLE[
                        (BATTERY_CYCLE.indexOf(s.batteryMode) + 1) % BATTERY_CYCLE.length
                      ];
                    return (
                      <td key={i} className="p-1 text-center">
                        <button
                          onClick={() =>
                            handleBlockUpdateWithEasySync(i, { batteryMode: nextMode })
                          }
                          className={`w-full rounded py-1.5 px-1 text-[11px] font-semibold transition-colors ${
                            s.batteryMode === 'CHARGE'
                              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                              : s.batteryMode === 'DISCHARGE'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : s.batteryMode === 'AUTO_SELF'
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                              : 'bg-slate-900 text-slate-400 border border-slate-800'
                          }`}
                        >
                          <div>
                            {s.batteryMode === 'AUTO_SELF' ? 'AUTO-0' : s.batteryMode}
                          </div>
                          <div className="text-[10px] opacity-85">
                            {res.batteryKw >= 0 ? `+${res.batteryKw}` : res.batteryKw}kW · {res.batterySocPct}%
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>

                {/* Asset 3: Electric Vehicle (60 kWh, 11 kW V2G) */}
                <tr>
                  <td className="py-2.5 px-2 font-sans">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <Car className="h-4 w-4 text-sky-400 shrink-0" />
                      <span>EV V2G (60 kWh)</span>
                    </div>
                    <div className="text-[11px] text-slate-400">Away 09–15 · ≥80% @ 06:00</div>
                  </td>
                  {visibleBlockIndices.map((i) => {
                    const s = hemsSchedule[i];
                    const block = TIME_BLOCKS[i];
                    const res = hemsResults[i];
                    if (block.evAway && difficulty > 1) {
                      return (
                        <td key={i} className="p-1 text-center">
                          <div className="w-full rounded py-1.5 px-1 text-[10px] bg-slate-900/50 text-slate-600 border border-slate-800/50">
                            <div>AWAY WORK</div>
                            <div>Commuting</div>
                          </div>
                        </td>
                      );
                    }
                    const nextEv =
                      EV_CYCLE[(EV_CYCLE.indexOf(s.evMode) + 1) % EV_CYCLE.length];
                    return (
                      <td key={i} className="p-1 text-center">
                        <button
                          onClick={() =>
                            handleBlockUpdateWithEasySync(i, { evMode: nextEv })
                          }
                          className={`w-full rounded py-1.5 px-1 text-[11px] font-semibold transition-colors ${
                            s.evMode === 'CHARGE_11KW'
                              ? 'bg-sky-500/25 text-sky-200 border border-sky-400/50'
                              : s.evMode === 'V2G_DISCHARGE_11KW'
                              ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                              : 'bg-slate-900 text-slate-400 border border-slate-800'
                          }`}
                        >
                          <div>
                            {s.evMode === 'CHARGE_11KW'
                              ? 'CHG +11kW'
                              : s.evMode === 'V2G_DISCHARGE_11KW'
                              ? 'V2G -11kW'
                              : 'IDLE'}
                          </div>
                          <div className="text-[10px] opacity-85">SoC {res.evSocPct}%</div>
                        </button>
                      </td>
                    );
                  })}
                </tr>

                {/* Asset 4: Heat Pump & Thermal Buffer (4 kW) */}
                <tr>
                  <td className="py-2.5 px-2 font-sans">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <Flame className="h-4 w-4 text-orange-400 shrink-0" />
                      <span>Heat Pump (4 kW)</span>
                    </div>
                    <div className="text-[11px] text-slate-400">Keep indoor ≥ 19.0°C</div>
                  </td>
                  {visibleBlockIndices.map((i) => {
                    const s = hemsSchedule[i];
                    const res = hemsResults[i];
                    return (
                      <td key={i} className="p-1 text-center">
                        <button
                          onClick={() =>
                            handleBlockUpdateWithEasySync(i, {
                              heatPumpOn: !s.heatPumpOn,
                            })
                          }
                          className={`w-full rounded py-1.5 px-1 text-[11px] font-semibold transition-colors ${
                            s.heatPumpOn
                              ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                              : 'bg-slate-900 text-slate-400 border border-slate-800'
                          }`}
                        >
                          <div>{s.heatPumpOn ? 'ON +4kW' : 'OFF 0kW'}</div>
                          <div
                            className={`text-[10px] ${
                              res.indoorTempC < 19 ? 'text-rose-400 font-bold' : 'opacity-85'
                            }`}
                          >
                            {res.indoorTempC.toFixed(1)}°C
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>

                {/* Asset 5: Shiftable Wet Appliances (3 kW) */}
                <tr>
                  <td className="py-2.5 px-2 font-sans">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <Shirt className="h-4 w-4 text-indigo-400 shrink-0" />
                      <span>Wet Appliances (3 kW)</span>
                    </div>
                    <div className="text-[11px] text-slate-400">Run 1 block before 24:00</div>
                  </td>
                  {visibleBlockIndices.map((i) => {
                    const s = hemsSchedule[i];
                    return (
                      <td key={i} className="p-1 text-center">
                        <button
                          onClick={() => {
                            hemsSchedule.forEach((_, idx) => {
                              onUpdateHemsBlock(idx, { laundryOn: idx === i });
                            });
                          }}
                          className={`w-full rounded py-1.5 px-1 text-[11px] font-semibold transition-colors ${
                            s.laundryOn
                              ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/50'
                              : 'bg-slate-900 text-slate-500 border border-slate-800'
                          }`}
                        >
                          <div>{s.laundryOn ? 'WASH +3kW' : 'IDLE'}</div>
                          <div className="text-[10px] opacity-80">
                            {s.laundryOn ? 'Active Slot' : 'Move Here'}
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>

                {/* Physical Constraint Row: 3x25A Main Fuse Load Bar + M_scale=2500 Cluster Impact */}
                <tr className="bg-[#0B0F17]">
                  <td className="py-3 px-2 font-sans">
                    <div className="font-bold text-white">3×25A Main Fuse Bar</div>
                    <div className="text-[11px] text-slate-400">
                      Max Limit: {fuseLimitKw} kW (×2,500 Homes)
                    </div>
                  </td>
                  {visibleBlockIndices.map((i) => {
                    const res = hemsResults[i];
                    const isOver = res.fuseStatus === 'OVERLOAD';
                    const isWarn = res.fuseStatus === 'WARNING';
                    return (
                      <td key={i} className="p-1.5 text-center">
                        <div
                          className={`rounded p-1.5 border ${
                            isOver
                              ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                              : isWarn
                              ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          }`}
                        >
                          <div className="text-[11px] font-bold">
                            {res.netGridKw >= 0 ? `+${res.netGridKw.toFixed(1)}` : res.netGridKw.toFixed(1)} kW
                          </div>
                          <div className="text-[9.5px] text-sky-300">
                            Grid: {res.macroClusterMw >= 0 ? `+${res.macroClusterMw}` : res.macroClusterMw} MW
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-300">
                            {res.blockCostEur <= 0
                              ? `+€${Math.abs(res.blockCostEur).toFixed(2)}`
                              : `-€${res.blockCostEur.toFixed(2)}`}
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 2. SUPPLIER WORKSPACE ("De Energieleverancier")
  // ============================================================================
  if (role === 'SUPPLIER') {
    const avgEpexEurKwh =
      epexPrices.reduce((a, b) => a + b, 0) / epexPrices.length / 1000;

    return (
      <div className="space-y-4">
        {renderActionExpectationGuide()}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-sky-400" />
                  <span>1. Retail Tariff Designer &amp; Terugleverkosten</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Adjust rates to balance household elasticity (out of 100,000 homes) vs wholesale EPEX costs.
                </p>
              </div>
              <div className="text-right font-mono">
                <div className="text-xs text-slate-400">Active Customer Base</div>
                <div className="text-sm font-bold text-emerald-400">
                  {supplierState.activeHouseholds.toLocaleString()} Homes ({supplierState.marketSharePct.toFixed(1)}%)
                </div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300 font-medium">Fixed Retail Import Rate (€/kWh):</span>
                  <span className="font-mono font-bold text-white">
                    €{supplierState.fixedRateEurKwh.toFixed(2)} / kWh
                  </span>
                </div>
                <input
                  type="range"
                  min={0.20}
                  max={0.48}
                  step={0.01}
                  value={supplierState.fixedRateEurKwh}
                  onChange={(e) => {
                    const rate = Number(e.target.value);
                    const share = Math.max(
                      12,
                      Math.min(
                        62,
                        Number(
                          (
                            58 -
                            (rate - 0.2) * 115 -
                            supplierState.terugleverKostenEurKwh * 45
                          ).toFixed(1)
                        )
                      )
                    );
                    onUpdateSupplier({
                      fixedRateEurKwh: rate,
                      marketSharePct: share,
                      activeHouseholds: Math.round(share * 1000),
                    });
                  }}
                  className="w-full accent-sky-400"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300 font-medium">
                    Solar Feed-in Penalty (Terugleverkosten €/kWh):
                  </span>
                  <span className="font-mono font-bold text-amber-300">
                    €{supplierState.terugleverKostenEurKwh.toFixed(2)} / kWh
                  </span>
                </div>
                <input
                  type="range"
                  min={0.0}
                  max={0.18}
                  step={0.01}
                  value={supplierState.terugleverKostenEurKwh}
                  onChange={(e) => {
                    const pen = Number(e.target.value);
                    const share = Math.max(
                      12,
                      Math.min(
                        62,
                        Number(
                          (
                            58 -
                            (supplierState.fixedRateEurKwh - 0.2) * 115 -
                            pen * 45
                          ).toFixed(1)
                        )
                      )
                    );
                    onUpdateSupplier({
                      terugleverKostenEurKwh: pen,
                      marketSharePct: share,
                      activeHouseholds: Math.round(share * 1000),
                    });
                  }}
                  className="w-full accent-amber-400"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300 font-medium">
                    OTC Bilateral PPA Hedge Volume (MW per Block):
                  </span>
                  <span className="font-mono font-bold text-sky-300">
                    {supplierState.otcHedgedMwPerBlock} MW @ €78/MWh
                  </span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={160}
                  step={5}
                  value={supplierState.otcHedgedMwPerBlock}
                  onChange={(e) =>
                    onUpdateSupplier({ otcHedgedMwPerBlock: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-white mb-1">
                2. Customer Load &amp; Noon Solar Dump Forecast (8 Blocks)
              </h3>
              <p className="text-xs text-slate-400 mb-3">
                Avg Day-Ahead EPEX: <strong>€{(avgEpexEurKwh * 1000).toFixed(0)}/MWh</strong> (€{avgEpexEurKwh.toFixed(3)}/kWh). Click any block to match EPEX purchase volume.
              </p>
              <div className="grid grid-cols-8 gap-1.5 text-center font-mono text-xs">
                {TIME_BLOCKS.map((b, i) => {
                  const expectedCustomerMw = Math.round(
                    (supplierState.activeHouseholds / 1000) *
                      (b.baseHouseLoadKw * 1.9 - scenario.solarProfile[i] * 2.1)
                  );
                  const boughtMw = supplierState.epexPurchasedMw[i];
                  return (
                    <div
                      key={b.index}
                      className="rounded border border-slate-800 bg-[#0B0F17] p-2 flex flex-col justify-between"
                    >
                      <div className="text-[10px] text-slate-400">{b.shortLabel}</div>
                      <div className="my-1.5">
                        <div className="text-[10px] text-slate-500">Cust Load</div>
                        <div className="font-bold text-white">{expectedCustomerMw} MW</div>
                      </div>
                      <div className="mb-1.5">
                        <div className="text-[10px] text-slate-500">Bought</div>
                        <div className="font-bold text-sky-400">{boughtMw} MW</div>
                      </div>
                      <button
                        onClick={() => {
                          const next = [...supplierState.epexPurchasedMw];
                          next[i] = expectedCustomerMw;
                          onUpdateSupplier({ epexPurchasedMw: next });
                        }}
                        className="rounded bg-slate-800 hover:bg-sky-500 hover:text-slate-950 py-1 text-[10px] font-sans font-bold text-slate-300 transition-colors"
                      >
                        Match
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-400">
                Unhedged volume mismatches are billed at the live TenneT Imbalance Price.
              </span>
              <button
                onClick={() => {
                  const matched = TIME_BLOCKS.map((b, i) =>
                    Math.round(
                      (supplierState.activeHouseholds / 1000) *
                        (b.baseHouseLoadKw * 1.9 - scenario.solarProfile[i] * 2.1)
                    )
                  );
                  onUpdateSupplier({ epexPurchasedMw: matched });
                }}
                className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 transition-colors"
              >
                Auto-Hedge All 8 Blocks
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 3. CSP WORKSPACE ("Congestion Service Provider" — GOPACS IDCONS Pairing)
  // ============================================================================
  if (role === 'CSP') {
    const selectedCounterNode =
      nodes.find((n) => n.id === counterNodeId) || nodes[2];

    return (
      <div className="space-y-4">
        {renderActionExpectationGuide()}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Battery className="h-4 w-4 text-emerald-400" />
                <span>1. Virtual Power Plant (VPP) Fleet Wall</span>
              </h3>
              <p className="text-xs text-slate-400">
                Aggregated End User batteries, smart EV chargers &amp; industrial boilers across the 4 Dutch DSO regions.
              </p>
            </div>

            <div className="space-y-2">
              {cspFleet.map((pool) => (
                <div
                  key={pool.nodeId}
                  className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3 flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{pool.nodeName}</div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      Charge Cap: <span className="text-sky-400">+{pool.availableChargeMw} MW</span> ·
                      Discharge: <span className="text-emerald-400">-{pool.availableDischargeMw} MW</span>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-xs font-bold text-amber-300">{pool.socPct}% SoC</div>
                    <div className="text-[10px] text-slate-500">Fleet Ready</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-amber-400" />
                <span>2. GOPACS Dual-Order Ticket (Step 4 Engine Validation)</span>
              </h3>
              <p className="text-xs text-slate-400">
                Engine checks: (1) ΔP_A + ΔP_B = 0.0 MW National Balance Neutrality, and (2) Safe Node Check (Leg 2 counter-node ≤ 100% thermal load).
              </p>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0F17] px-3 py-2 text-xs">
              <span className="text-slate-300 font-medium">
                Select Uncongested Counter-Zone (Leg 2 Safe Node):
              </span>
              <div className="flex items-center gap-1.5">
                {(['NODE_NORTH', 'NODE_WEST', 'NODE_PORT'] as GridNodeId[]).map((nid) => (
                  <button
                    key={nid}
                    onClick={() => setCounterNodeId(nid)}
                    className={`px-2.5 py-1 rounded text-xs font-mono font-semibold transition-colors ${
                      counterNodeId === nid
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {nid.replace('NODE_', '')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {gopacsRequests.map((req) => {
                const isSolved = req.solvedByPlayer || req.solvedByCpu;
                const estPayoutEur = Math.round(
                  req.requiredMw * 3 * (req.maxSpreadEurMwh - 18)
                );
                const validation = validateGopacsPairedOrder(req, selectedCounterNode);

                return (
                  <div
                    key={req.id}
                    className={`rounded-lg border p-3 transition-all ${
                      isSolved
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-rose-500/50 bg-[#0B0F17]'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-bold text-white">
                          <span className="text-rose-400">[{req.dsoOperator} RED ALERT]</span>
                          <span>{req.nodeName}</span>
                          <span>·</span>
                          <span className="font-mono text-amber-300">Block {req.blockLabel}</span>
                        </div>
                        <div className="text-xs text-slate-300 mt-1">
                          Leg A ({req.nodeName}):{' '}
                          <strong>
                            {req.direction === 'REDUCE_GENERATION_OR_INCREASE_LOAD'
                              ? `Charge +${req.requiredMw} MW`
                              : `Discharge -${req.requiredMw} MW`}
                          </strong>{' '}
                          ↔ Leg B ({counterNodeId.replace('NODE_', '')}):{' '}
                          <strong>Opposite {req.requiredMw} MW (ΔNational = 0 MW)</strong>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-1">
                          Spread Bounty: <strong className="text-emerald-400">€{req.maxSpreadEurMwh}/MWh</strong> ·
                          Profit: <strong className="text-amber-300">+€{estPayoutEur.toLocaleString()}</strong> ·{' '}
                          <span className={validation.valid ? 'text-sky-300' : 'text-rose-400'}>
                            {validation.reason}
                          </span>
                        </div>
                      </div>

                      {isSolved ? (
                        <span className="px-3 py-1.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-xs font-bold whitespace-nowrap shrink-0">
                          {req.solvedByPlayer ? '✓ SOLVED BY YOU' : 'SOLVED BY CPU CSP'}
                        </span>
                      ) : (
                        <button
                          disabled={!validation.valid}
                          onClick={() => onSolveGopacsRequest(req.id, counterNodeId)}
                          className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                            validation.valid
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          Dispatch Balanced Pair (+€{estPayoutEur.toLocaleString()})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 4. BRP WORKSPACE ("Programmaverantwoordelijke / Wholesale Trader")
  // ============================================================================
  if (role === 'BRP') {
    return (
      <div className="space-y-4">
        {renderActionExpectationGuide()}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-sky-400" />
                  <span>1. BRP Generation Portfolio &amp; E-Program Schedule (8 Blocks)</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Assets: {brpState.offshoreWindCapacityMw} MW Offshore Wind (€0/MWh) · {brpState.gasCcgtCapacityMw} MW Gas CCGT (€90/MWh) · {brpState.solarParkCapacityMw} MW Solar
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-1.5 text-left font-sans">Metric</th>
                    {TIME_BLOCKS.map((b, i) => (
                      <th
                        key={b.index}
                        onClick={() => onSelectBlock(i)}
                        className={`py-1.5 px-1 text-center cursor-pointer ${
                          activeBlockIndex === i ? 'bg-sky-500/20 text-white' : ''
                        }`}
                      >
                        {b.shortLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  <tr>
                    <td className="py-1.5 font-sans text-slate-300">EPEX Clearing (€/MWh)</td>
                    {epexPrices.map((p, i) => (
                      <td
                        key={i}
                        className={`py-1.5 text-center font-bold ${
                          p < 0 ? 'text-emerald-400' : p > 140 ? 'text-rose-400' : 'text-amber-300'
                        }`}
                      >
                        €{p}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans text-slate-300">E-Program Net (MW)</td>
                    {brpState.eProgramMw.map((mw, i) => (
                      <td key={i} className="py-1.5 text-center text-white">
                        {mw >= 0 ? `+${mw}` : mw}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-1.5 font-sans text-slate-300">Intraday Traded (MW)</td>
                    {brpState.intradayNetMw.map((mw, i) => (
                      <td key={i} className="py-1.5 text-center text-sky-400">
                        {mw >= 0 ? `+${mw}` : mw}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">
                  Submit EPEX Bid (Block {TIME_BLOCKS[activeBlockIndex].shortLabel}):
                </span>
                <select
                  value={bidType}
                  onChange={(e) => setBidType(e.target.value as 'SUPPLY' | 'DEMAND')}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                >
                  <option value="SUPPLY">SELL Supply</option>
                  <option value="DEMAND">BUY Demand</option>
                </select>
                <input
                  type="number"
                  value={bidVolumeMw}
                  onChange={(e) => setBidVolumeMw(Number(e.target.value))}
                  className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-white"
                  placeholder="MW"
                />
                <span className="text-slate-400">MW @</span>
                <input
                  type="number"
                  value={bidPriceEur}
                  onChange={(e) => setBidPriceEur(Number(e.target.value))}
                  className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-white"
                  placeholder="€/MWh"
                />
                <span className="text-slate-400">€/MWh</span>
              </div>
              <button
                onClick={() =>
                  onAddEpexBid({
                    owner: 'Player BRP',
                    isPlayer: true,
                    type: bidType,
                    blockIndex: activeBlockIndex,
                    volumeMw: bidVolumeMw,
                    priceEurMwh: bidPriceEur,
                    assetLabel: bidType === 'SUPPLY' ? 'CCGT / Wind' : 'Portfolio Hedge',
                  })
                }
                className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-sky-400 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Post EPEX Bid ({playerEpexBids.length})</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-4">
            <div className="rounded-lg border border-amber-500/40 bg-[#0B0F17] p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Zap className="h-4 w-4" />
                  <span>Live Passive Balancing Override Slider</span>
                </span>
                <span className="font-mono text-xs font-bold text-white">
                  {brpState.liveOverrideMw >= 0
                    ? `+${brpState.liveOverrideMw} MW (Long)`
                    : `${brpState.liveOverrideMw} MW (Short)`}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mb-2">
                Deviate from your E-Program to help TenneT balance the grid ({tsoState.liveImbalancePriceEurMwh} €/MWh).{' '}
                {difficulty === 3
                  ? 'Expert Mode: Over-steering triggers Regeltoestand 2 Dual Pricing!'
                  : 'Single imbalance pricing active.'}
              </p>
              <input
                type="range"
                min={-50}
                max={50}
                step={5}
                value={brpState.liveOverrideMw}
                onChange={(e) =>
                  onUpdateBrp({ liveOverrideMw: Number(e.target.value) })
                }
                className="w-full accent-amber-400"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-1">
                <span>-50 MW (Ramp Down / Charge)</span>
                <span>0 MW (Follow E-Program)</span>
                <span>+50 MW (Ramp Up CCGT)</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-white mb-2">
                2. Intraday Continuous Limit Order Book (CPU Counterparties)
              </h4>
              <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                {intradayOrders.slice(0, 8).map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between rounded border border-slate-800 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-mono"
                  >
                    <div>
                      <span
                        className={`font-bold ${
                          ord.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {ord.side}
                      </span>{' '}
                      <span className="text-white">{ord.volumeMw} MW</span> ·{' '}
                      <span className="text-slate-400">
                        {TIME_BLOCKS[ord.blockIndex].shortLabel}
                      </span>{' '}
                      @ <span className="text-amber-300">€{ord.priceEurMwh}</span>
                    </div>
                    {ord.filled ? (
                      <span className="text-[10px] text-emerald-400 font-bold">FILLED</span>
                    ) : (
                      <button
                        onClick={() => onFillIntradayOrder(ord.id)}
                        className="rounded bg-slate-800 hover:bg-sky-500 hover:text-slate-950 px-2 py-0.5 text-[10px] font-sans font-bold text-slate-200 transition-colors"
                      >
                        Trade
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 5. DSO WORKSPACE ("Regionale Netbeheerder — Liander / Enexis / Stedin")
  // ============================================================================
  if (role === 'DSO') {
    const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[1];

    return (
      <div className="space-y-4">
        {renderActionExpectationGuide()}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-sky-400" />
                <span>1. Regional Substation &amp; Transformer Load Control</span>
              </h3>
              <p className="text-xs text-slate-400">
                Green ≤ 85% · Yellow 85–100% · Red &gt; 100% (Trips at &gt;110% in Phase 4!).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {nodes.map((n) => {
                const flow = n.actualFlowMw[activeBlockIndex] ?? 0;
                const pct = Math.round((Math.abs(flow) / n.thermalLimitMw) * 100);
                const isSelected = n.id === selectedNode.id;
                return (
                  <button
                    key={n.id}
                    onClick={() => onSelectNode(n.id)}
                    className={`rounded-lg border p-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-sky-400 bg-sky-500/10'
                        : 'border-slate-800 bg-[#0B0F17] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span>{n.name}</span>
                      <span
                        className={`font-mono ${
                          pct > 100
                            ? 'text-rose-400'
                            : pct > 85
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-1">
                      Cap: {n.thermalLimitMw} MW · Queue: {n.waitingListConnections} cos
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-white">{selectedNode.name}</div>
                <div className="text-slate-400">
                  CBC Capped: {selectedNode.cbcCappedMw} MW · Upgrades: Lv.{selectedNode.upgradeLevel}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onIssueCbcContract(selectedNode.id)}
                  className="rounded-lg bg-sky-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-sky-400 transition-colors"
                >
                  Issue CBC Contract (-35 MW Peak)
                </button>
                <button
                  onClick={() => onUpgradeTransformer(selectedNode.id)}
                  className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 font-bold text-amber-300 hover:bg-amber-500/25 transition-colors"
                >
                  Expand Transformer (+75 MW)
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                2. DSO GOPACS Congestion Bounty Desk
              </h3>
              <p className="text-xs text-slate-400">
                Offer a fair spread bounty (€/MWh) so human or CPU CSPs dispatch their VPP batteries and save your substation from blacking out.
              </p>
            </div>
            <div className="space-y-2">
              {gopacsRequests.map((req) => {
                const isSolved = req.solvedByPlayer || req.solvedByCpu;
                return (
                  <div
                    key={req.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0F17] p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {req.nodeName} · Block {req.blockLabel} ({req.requiredMw} MW Overload)
                      </div>
                      <div className="font-mono text-slate-400 mt-0.5">
                        Current Max Spread Subsidy:{' '}
                        <strong className="text-amber-300">€{req.maxSpreadEurMwh}/MWh</strong>
                      </div>
                    </div>
                    {isSolved ? (
                      <span className="font-mono font-bold text-emerald-400">
                        ✓ MITIGATED
                      </span>
                    ) : (
                      <button
                        onClick={() => onBoostGopacsBounty(req.id, 25)}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                      >
                        Boost Subsidy &amp; Clear (+€25/MWh)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 6. TSO WORKSPACE ("Landelijke Netbeheerder — TenneT 380 kV")
  // ============================================================================
  return (
    <div className="space-y-4">
      {renderActionExpectationGuide()}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Gauge className="h-4 w-4 text-sky-400" />
                <span>1. TenneT National 50.00 Hz &amp; Reserve Auction</span>
              </h3>
              <p className="text-xs text-slate-400">
                Procure FCR and aFRR balancing capacity within the ACM regulated budget (€{tsoState.regulatedBudgetLimitEur.toLocaleString()}).
              </p>
            </div>
            <div className="text-right font-mono">
              <div className="text-xs text-slate-400">National Frequency</div>
              <div className="text-base font-bold text-emerald-400">
                {tsoState.systemFrequencyHz.toFixed(3)} Hz
              </div>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Procured aFRR Reserve Capacity (MW):</span>
                <span className="font-mono font-bold text-sky-300">
                  {tsoState.procuredAfrrMw} MW
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={500}
                step={20}
                value={tsoState.procuredAfrrMw}
                onChange={(e) => {
                  const mw = Number(e.target.value);
                  onUpdateTso({
                    procuredAfrrMw: mw,
                    reserveBudgetSpentEur: mw * 150,
                  });
                }}
                className="w-full accent-sky-400"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0F17] p-3">
              <div>
                <div className="font-bold text-white">Automatic aFRR Merit Order Ladder</div>
                <div className="text-slate-400">
                  Automatically dampens real-time frequency deviations in Phase 4
                </div>
              </div>
              <button
                onClick={() =>
                  onUpdateTso({ autoAfrrEnabled: !tsoState.autoAfrrEnabled })
                }
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                  tsoState.autoAfrrEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                }`}
              >
                {tsoState.autoAfrrEnabled ? 'AUTO aFRR ON' : 'MANUAL ONLY'}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#0F172A] p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-white">
              2. Emergency mFRRda Reserve Activation &amp; Regeltoestand Control
            </h3>
            <p className="text-xs text-slate-400">
              Manually dispatch upward (+MW) or downward (-MW) emergency reserves when offshore wind trips or system imbalance spikes (f_t = 50.00 + ΔP_sys / 1000).
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono text-xs">
            <div className="rounded border border-slate-800 bg-[#0B0F17] p-3">
              <div className="text-slate-400 text-[10px]">SYSTEM IMBALANCE</div>
              <div className="text-sm font-bold text-white mt-1">
                {tsoState.liveSystemImbalanceMw >= 0
                  ? `+${tsoState.liveSystemImbalanceMw}`
                  : tsoState.liveSystemImbalanceMw}{' '}
                MW
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-[#0B0F17] p-3">
              <div className="text-slate-400 text-[10px]">REGELTOESTAND</div>
              <div className="text-sm font-bold text-amber-300 mt-1">
                State {tsoState.currentRegulationState > 0 ? '+' : ''}
                {tsoState.currentRegulationState}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-[#0B0F17] p-3">
              <div className="text-slate-400 text-[10px]">IMBALANCE PRICE</div>
              <div className="text-sm font-bold text-sky-400 mt-1">
                €{tsoState.liveImbalancePriceEurMwh}/MWh
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              onClick={() =>
                onUpdateTso({
                  manualMfrrdaActivatedMw: tsoState.manualMfrrdaActivatedMw - 50,
                })
              }
              className="flex-1 rounded-lg border border-sky-500/40 bg-sky-500/15 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25 transition-colors"
            >
              Downward mFRRda (-50 MW)
            </button>
            <button
              onClick={() => onUpdateTso({ manualMfrrdaActivatedMw: 0 })}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700 transition-colors"
            >
              Reset (0 MW)
            </button>
            <button
              onClick={() =>
                onUpdateTso({
                  manualMfrrdaActivatedMw: tsoState.manualMfrrdaActivatedMw + 50,
                })
              }
              className="flex-1 rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              Upward mFRRda (+50 MW)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
